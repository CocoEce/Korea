import test from "node:test";
import assert from "node:assert/strict";
import { MapsService } from "../service.mjs";
import { MemoryStore } from "../store.mjs";
import { createMapsServer } from "../http.mjs";
const DAY = 86400000;
async function setup() {
  let now = 1000000,
    initiated = 0,
    exchanged = 0,
    details = 0;
  const store = new MemoryStore(),
    google = {
      consent: async (state) => ({
        url: "https://accounts.google.com/o/oauth2/v2/auth?state=" + state,
        verifier: "private-verifier",
      }),
      exchange: async () => {
        exchanged++;
        return {};
      },
      initiate: async () => {
        initiated++;
        return {
          archiveJobId: "job-" + initiated,
          accessType: "ACCESS_TYPE_TIME_BASED",
        };
      },
      state: async () => ({ state: "COMPLETE" }),
      snapshot: async (job) => ({
        id: job.id,
        generation: job.generation,
        at: job.startedAt,
        complete: true,
        origin: "google-export",
        lists: [
          {
            id: "maps-gnouf",
            sourceName: "Gnouf",
            items: [
              {
                cid: "1",
                name: "Fictif",
                url: "https://www.google.com/maps?cid=1",
                sourceNote: "",
              },
            ],
          },
        ],
      }),
      coordinates: async (items) => {
        details += items.length;
        return {
          coordinates: items.map((p) => ({
            cid: p.cid,
            placeId: "place-" + p.cid,
            lat: 36,
            lng: 127,
          })),
          failures: [],
        };
      },
      revoke: async () => {},
    };
  const service = new MapsService({
    store,
    google,
    setupCode: async () => "private-invite",
    clock: () => now,
  });
  return {
    store,
    google,
    service,
    advance: (ms) => (now += ms),
    counters: () => ({ initiated, exchanged, details }),
  };
}
async function pair(ctx) {
  const pending = await ctx.service.connect("private-invite");
  const state = new URL(pending.authorizationUrl).searchParams.get("state");
  await ctx.service.callback(state, "authorization-code");
  return (await ctx.service.pair(pending.pairingToken)).token;
}
test("Code privé, état OAuth à usage unique et autorisations absentes des réponses de statut", async () => {
  const ctx = await setup();
  await assert.rejects(ctx.service.connect("wrong"), /CONNECTION_CODE/);
  const pending = await ctx.service.connect("private-invite"),
    state = new URL(pending.authorizationUrl).searchParams.get("state");
  await assert.rejects(ctx.service.callback("wrong", "code"), /OAUTH_STATE/);
  assert.equal(ctx.counters().exchanged, 0);
  await ctx.service.callback(state, "code");
  await assert.rejects(ctx.service.callback(state, "code"), /OAUTH_STATE/);
  const { token } = await ctx.service.pair(pending.pairingToken);
  await assert.rejects(
    ctx.service.pair(pending.pairingToken),
    /PAIRING_EXPIRED/,
  );
  const status = await ctx.service.status(token);
  assert.equal(status.phase, "connected");
  assert.equal(JSON.stringify(status).includes("private"), false);
  await assert.rejects(
    ctx.service.status("other-token"),
    /CONNECTION_REQUIRED/,
  );
});
test("Appairage expiré : aucun échange de code ni session créée", async () => {
  const c = await setup(),
    p = await c.service.connect("private-invite");
  c.advance(11 * 60000);
  await assert.rejects(
    c.service.callback(
      new URL(p.authorizationUrl).searchParams.get("state"),
      "code",
    ),
    /OAUTH_STATE/,
  );
  await assert.rejects(c.service.pair(p.pairingToken), /PAIRING_EXPIRED/);
  assert.equal(c.counters().exchanged, 0);
});
test("Ouverture, manuel et déclencheur concurrent : un export et délai minimal de 24 h", async () => {
  const c = await setup(),
    token = await pair(c);
  await Promise.all(Array.from({ length: 10 }, () => c.service.sync(token)));
  assert.equal(c.counters().initiated, 1);
  await c.service.tick();
  assert.equal((await c.service.status(token)).phase, "ready");
  await c.service.sync(token);
  assert.equal(c.counters().initiated, 1);
  c.advance(DAY + 60001);
  await c.service.tick();
  assert.equal(c.counters().initiated, 2);
});
test("Initiation réseau incertaine : aucune répétition automatique, aucun résultat incomplet livré", async () => {
  const c = await setup(),
    token = await pair(c);
  c.google.initiate = async () => {
    throw Error("NETWORK_UNKNOWN");
  };
  await assert.rejects(c.service.sync(token), /NETWORK_UNKNOWN/);
  c.advance(2 * DAY);
  await c.service.tick();
  assert.equal((await c.service.status(token)).phase, "uncertain");
  await assert.rejects(c.service.snapshot(token), /EXPORT_NOT_COMPLETE/);
});
test("Une seule collection sélectionnée, coordonnées bornées au catalogue et quota local", async () => {
  const c = await setup(),
    token = await pair(c);
  await c.service.sync(token);
  await c.service.tick();
  await c.service.snapshot(token);
  await assert.rejects(
    c.service.coordinates(token, ["999"]),
    /NOT_IN_SELECTED/,
  );
  assert.equal(c.counters().details, 0);
  await c.service.coordinates(token, ["1"]);
  assert.equal(c.counters().details, 1);
  await c.store.atomic((s) => {
    s.usage.daily = 250;
  });
  await assert.rejects(c.service.coordinates(token, ["1"]), /QUOTA/);
  assert.equal(c.counters().details, 1);
  c.google.paidCallsApproved = false;
  await assert.rejects(c.service.coordinates(token, ["1"]), /NOT_APPROVED/);
});
test("Déconnexion révoque puis supprime les identités et l’autorisation du téléphone", async () => {
  const c = await setup(),
    token = await pair(c);
  await c.service.sync(token);
  await c.service.tick();
  await c.service.snapshot(token);
  await c.service.disconnect(token);
  await assert.rejects(c.service.status(token), /CONNECTION_REQUIRED/);
  assert.equal(c.store.identities.size, 0);
});
test("HTTP : origine étrangère, champs du jeu et déclencheur sans identité refusés", async (t) => {
  const c = await setup(),
    server = createMapsServer({
      service: c.service,
      frontendURL: "https://cocoece.github.io/Korea/",
      verifyTick: async () => {
        throw Error("SCHEDULER_AUTH_REQUIRED");
      },
    });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = "http://127.0.0.1:" + server.address().port;
  const post = (path, body, origin = "https://cocoece.github.io") =>
    fetch(url + path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (
      await post(
        "/connect",
        { setupCode: "private-invite" },
        "https://evil.example",
      )
    ).status,
    403,
  );
  const game = await post("/connect", {
    setupCode: "private-invite",
    photos: ["never-upload"],
  });
  assert.equal((await game.json()).error, "BODY_FIELDS_REJECTED");
  assert.equal(
    (await (await post("/internal/tick", {})).json()).error,
    "SCHEDULER_AUTH_REQUIRED",
  );
  const valid = await (
    await post("/connect", { setupCode: "private-invite" })
  ).json();
  assert.ok(valid.pairingToken);
  assert.equal(c.counters().initiated, 0);
});
