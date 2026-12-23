import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { Runtime } from "./runtime.mjs";
import { GeoPOC, GEO_MASK, GEO_CACHE_TTL } from "./geo.mjs";

const SECRET = "fixture-secret-never-persist";
async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gnouf-geo-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const runtime = new Runtime(root);
  await runtime.write("geo-approval.json", {
    approved: true,
    maxUSD: 0.1,
    usageRegion: "EEA",
  });
  let at = 1000000000;
  const calls = [];
  const request = async (url, init) => {
    calls.push({ url, init });
    if (options.handler) return options.handler(url, init, calls.length);
    if (url.includes("resolveMapsUrls"))
      return Response.json({
        entities: Array.from({ length: 8 }, (_, i) => ({
          place: "places/ChIJfixture" + i,
        })),
      });
    const id = url.split("/").at(-1);
    return Response.json({
      id,
      location: { latitude: 0, longitude: 2.5 },
      attributions: [
        { provider: "Fournisseur fictif", providerUri: "https://example.com" },
      ],
    });
  };
  const geo = await new GeoPOC(runtime, { request, now: () => at }).init();
  geo.loadKey = async () => SECRET;
  geo.target = async () => ({
    inputHash: "fixture-hash",
    snapshotAt: 1,
    collection: {
      id: "fixture-list",
      records: Array.from({ length: 8 }, (_, i) => ({
        cid: String(i + 1),
        url: `https://www.google.com/maps?cid=${i + 1}`,
      })),
    },
  });
  return {
    root,
    runtime,
    geo,
    calls,
    setTime(value) {
      at = value;
    },
  };
}

test("Géographie simulée : un lot de huit URL, huit Details Essentials, aucune clé ni coordonnée dans le rapport permanent", async (t) => {
  const { root, runtime, geo, calls } = await fixture(t);
  await geo.run("demo");
  assert.equal(calls.length, 9);
  assert.equal(JSON.parse(calls[0].init.body).urls.length, 8);
  assert.equal(
    calls
      .slice(1)
      .every((c) => c.init.headers["X-Goog-FieldMask"] === GEO_MASK),
    true,
  );
  assert.equal(
    calls.every((c) => c.init.headers["X-Goog-Api-Key"] === SECRET),
    true,
  );
  const state = await runtime.read("geo-results.json");
  assert.equal(state.phase, "COMPLETE");
  assert.equal(state.requests.length, 9);
  assert.equal((await geo.status()).successRate, 100);
  const permanent = await fs.readFile(
    path.join(root, "geo-results.json"),
    "utf8",
  );
  assert.equal(permanent.includes(SECRET), false);
  assert.equal(permanent.includes("latitude"), false);
  assert.equal(permanent.includes("longitude"), false);
  await geo.run("demo");
  assert.equal(calls.length, 9, "Un second clic réutilise le résultat local");
});

test("Géographie simulée : échecs partiels et GPS invalide sans invention ni recherche par nom", async (t) => {
  const { geo, calls } = await fixture(t, {
    handler: (url) => {
      if (url.includes("resolveMapsUrls"))
        return Response.json({
          entities: Array.from({ length: 8 }, (_, i) =>
            i === 3 ? {} : { place: "places/ChIJfixture" + i },
          ),
          failedRequests: { 3: { code: 3 } },
        });
      const id = url.split("/").at(-1);
      return Response.json({
        id,
        location: { latitude: id.endsWith("5") ? 91 : 45, longitude: 2 },
      });
    },
  });
  await geo.run("demo");
  const status = await geo.status();
  assert.equal(status.phase, "PARTIAL");
  assert.equal(status.positioned, 6);
  assert.equal(status.resolved, 7);
  assert.equal(calls.length, 8);
  assert.equal(status.records[3].phase, "RESOLUTION_FAILED");
  assert.equal(status.records[5].phase, "NO_COORDINATES");
  assert.equal(
    calls.some((c) => c.url.includes("searchText")),
    false,
  );
});

test("Cache GPS supprimé à expiration ; Place IDs conservés et aucune actualisation réseau implicite", async (t) => {
  const { runtime, geo, calls, setTime } = await fixture(t);
  await geo.run("demo");
  setTime(1000000000 + GEO_CACHE_TTL + 1);
  const status = await geo.status();
  assert.equal(status.positioned, 0);
  assert.equal(status.resolved, 8);
  assert.equal(
    status.records.every((r) => r.phase === "EXPIRED"),
    true,
  );
  assert.deepEqual((await runtime.read("geo-cache.json")).points, {});
  assert.equal(calls.length, 9);
});

test("HTTP 403 : aucun message Google sensible stocké, aucun rejeu automatique de la résolution", async (t) => {
  const { runtime, geo, calls } = await fixture(t, {
    handler: () =>
      Response.json({ error: { message: SECRET } }, { status: 403 }),
  });
  await assert.rejects(geo.run("demo"), /GEO_HTTP_403/);
  assert.equal(
    JSON.stringify(await runtime.read("geo-results.json")).includes(SECRET),
    false,
  );
  await assert.rejects(geo.run("demo"), /GEO_RESOLUTION_ALREADY_ATTEMPTED/);
  assert.equal(calls.length, 1);
});

test("Secours avec clé existante : estimation 0,04 USD et identité Details contrôlée avant tout marqueur", async (t) => {
  const { geo } = await fixture(t, {
    handler: (url) =>
      url.includes("resolveMapsUrls")
        ? Response.json({
            entities: Array.from({ length: 8 }, (_, i) => ({
              place: "places/ChIJfixture" + i,
            })),
          })
        : Response.json({
            id: "ChIJother",
            location: { latitude: 45, longitude: 2 },
          }),
  });
  await geo.run("paid");
  const status = await geo.status();
  assert.equal(status.estimatedPaidUSD, 0.04);
  assert.equal(status.positioned, 0);
  assert.equal(
    status.records.every((r) => r.phase === "IDENTITY_CONFLICT"),
    true,
  );
});

test("Une erreur signalée masque le marqueur sans toucher au CSV ou aux XP", async (t) => {
  const { geo } = await fixture(t);
  await geo.run("demo");
  const view = {
    id: "fixture-list",
    summary: { positioned: 0 },
    places: [
      {
        key: "fixture",
        url: "https://www.google.com/maps?cid=1",
        ids: [{ type: "CID Google", value: "1" }],
        lat: null,
        lng: null,
        xp: { real: 0, credited: 5 },
      },
    ],
  };
  const before = JSON.stringify(view);
  assert.equal((await geo.overlay(view)).places[0].lat, 0);
  await geo.verify(0, "MISMATCH");
  assert.equal((await geo.overlay(view)).places[0].lat, null);
  assert.equal((await geo.overlay(view)).places[0].xp.credited, 5);
  assert.equal(JSON.stringify(view), before);
});
