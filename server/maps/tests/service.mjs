import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStore } from "../store.mjs";
import { MapsOAuthService } from "../service.mjs";

function makeFakeGoogle() {
  let jobState = "IN_PROGRESS";
  let revoked = false;
  return {
    setJobState: (s) => {
      jobState = s;
    },
    wasRevoked: () => revoked,
    oauthConfigured: () => true,
    placesConfigured: () => true,
    consent: (state) => ({
      url: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
      verifier: "pkce-verifier",
    }),
    exchange: async () => ({ expiresAt: Date.now() + 7 * 86400000 }),
    initiate: async () => ({
      archiveJobId: "job-1",
      accessType: "ACCESS_TYPE_TIME_BASED",
    }),
    state: async () => ({ state: jobState }),
    snapshot: async (job) => ({
      id: job.id,
      generation: job.generation,
      at: 2000,
      complete: true,
      origin: "google-export",
      lists: [
        {
          id: "maps-gnouf",
          sourceName: "Gnouf",
          items: [
            {
              cid: "101",
              name: "Café Bukchon",
              url: "https://www.google.com/maps?cid=101",
            },
          ],
        },
        {
          id: "maps-gnouf-a-faire",
          sourceName: "Gnouf à faire",
          items: [
            {
              cid: "202",
              name: "Parc Hangang",
              url: "https://www.google.com/maps?cid=202",
            },
          ],
        },
      ],
    }),
    coordinates: async (places) => ({
      coordinates: places.map((p) => ({
        id: p.id,
        placeId: "ChIJ" + p.id,
        lat: 37.55,
        lng: 126.98,
        acquiredAt: 3000,
        expiresAt: 3000 + 7 * 86400000,
        attribution: [],
      })),
      failures: [],
    }),
    revoke: async () => {
      revoked = true;
    },
  };
}

test("Cycle complet OAuth PKCE → pairing → sync manuelle → polling /status → snapshot multi-listes → coordonnées → déconnexion", async () => {
  let clock = 1000;
  const store = new MemoryStore();
  const google = makeFakeGoogle();
  const service = new MapsOAuthService({
    store,
    google,
    clock: () => clock,
  });

  // 1. Démarrage OAuth
  const { authorizationUrl, pairingToken } = await service.connect();
  const state = new URL(authorizationUrl).searchParams.get("state");
  assert.ok(state);
  assert.deepEqual(await service.pair(pairingToken), { pending: true });

  // 2. Callback Google + pairing
  await service.callback(state, "auth-code-123");
  const paired = await service.pair(pairingToken);
  assert.ok(paired.token);
  const bearer = paired.token;

  // 3. Synchronisation manuelle + délai 24h
  const started = await service.sync(bearer);
  assert.equal(started.phase, "working");
  assert.equal(started.canSync, false);

  // 4. Polling à la demande via /status (sans Cloud Scheduler)
  const stillWorking = await service.status(bearer);
  assert.equal(stillWorking.phase, "working");

  clock += 20000;
  google.setJobState("COMPLETE");
  const ready = await service.status(bearer);
  assert.equal(ready.phase, "ready");

  // 5. Récupération du snapshot Gnouf + Gnouf à faire
  const { snapshot } = await service.snapshot(bearer);
  assert.equal(snapshot.lists.length, 2);
  assert.equal(snapshot.lists[0].id, "maps-gnouf");
  assert.equal(snapshot.lists[1].id, "maps-gnouf-a-faire");

  // 6. Résolution de coordonnées protégée par session + quota
  const coords = await service.coordinates(bearer, [
    { id: "p1", url: "https://www.google.com/maps?cid=101" },
  ]);
  assert.equal(coords.coordinates.length, 1);

  // 7. Rejet d'une 2e synchro avant 24h
  await assert.rejects(() => service.sync(bearer), /GOOGLE_COOLDOWN_ACTIVE/);

  // 8. Déconnexion + révocation
  await service.disconnect(bearer);
  assert.equal(google.wasRevoked(), true);
  await assert.rejects(() => service.status(bearer), /CONNECTION_REQUIRED/);
});
