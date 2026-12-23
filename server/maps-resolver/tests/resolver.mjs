import test from "node:test";
import assert from "node:assert/strict";
import { GEO_MASK, resolveCoordinatesBatch } from "../resolver.mjs";

test("Pipeline URL → Place ID → Place Details Essentials (8 lieux en 9 requêtes comme le POC)", async () => {
  const calls = [];
  const places = Array.from({ length: 8 }, (_, i) => ({
    id: `p-${i + 1}`,
    url: `https://www.google.com/maps/place/Lieu+${i + 1}/data=!4m2!3m1!1s0x357ca2c74dfbdf11:0x${i + 1}`,
  }));

  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (url === "https://mapstools.googleapis.com/v1:resolveMapsUrls") {
      const body = JSON.parse(init.body);
      assert.equal(body.urls.length, 8);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          entities: body.urls.map((_, i) => ({ place: `places/ChIJMock${i + 1}` })),
        }),
      };
    }
    const placeId = decodeURIComponent(url.split("/").at(-1));
    assert.equal(init.headers["X-Goog-FieldMask"], GEO_MASK);
    const idx = Number(placeId.replace("ChIJMock", ""));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: placeId,
        location: { latitude: 37.5 + idx * 0.01, longitude: 126.9 + idx * 0.01 },
        attributions: [{ provider: "Google", providerUri: "https://maps.google.com" }],
      }),
    };
  };

  const result = await resolveCoordinatesBatch(places, {
    apiKey: "test-key",
    fetcher,
    now: () => 1700000000000,
  });

  assert.equal(calls.length, 9); // 1 batch resolveMapsUrls + 8 Place Details
  assert.equal(result.coordinates.length, 8);
  assert.equal(result.failures.length, 0);
  assert.equal(result.coordinates[0].placeId, "ChIJMock1");
  assert.equal(result.coordinates[0].expiresAt, 1700000000000 + 7 * 86400000);
});

test("Lieu introuvable et URL invalide gérés individuellement sans faire échouer le lot", async () => {
  const fetcher = async (url) => {
    if (url === "https://mapstools.googleapis.com/v1:resolveMapsUrls") {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          entities: [{ place: "places/ChIJOk" }, {}],
          failedRequests: [null, { message: "NOT_FOUND" }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: "ChIJOk",
        location: { latitude: 37.5512, longitude: 126.9882 },
        attributions: [],
      }),
    };
  };

  const result = await resolveCoordinatesBatch(
    [
      { id: "ok", url: "https://www.google.com/maps?cid=1" },
      { id: "missing", url: "https://www.google.com/maps?cid=2" },
      { id: "bad", url: "https://evil.example/maps?cid=3" },
    ],
    { apiKey: "test-key", fetcher, now: () => 1000 },
  );

  assert.equal(result.coordinates.length, 1);
  assert.equal(result.coordinates[0].id, "ok");
  assert.equal(result.failures.length, 2);
  assert.deepEqual(
    result.failures.map((f) => [f.id, f.error]).sort(),
    [
      ["bad", "INVALID_MAPS_URL"],
      ["missing", "PLACE_ID_UNRESOLVED"],
    ],
  );
});

test("Place ID déjà connu saute resolveMapsUrls et clé absente renvoie 503", async () => {
  await assert.rejects(
    () => resolveCoordinatesBatch([{ id: "a", url: "https://www.google.com/maps?cid=1" }], { apiKey: "" }),
    (err) => err.code === "RESOLVER_KEY_MISSING" && err.status === 503,
  );

  let calledResolve = false;
  const fetcher = async (url) => {
    if (url.includes("resolveMapsUrls")) calledResolve = true;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: "ChIJKnown",
        location: { latitude: 35.1796, longitude: 129.0756 },
        attributions: [],
      }),
    };
  };

  const res = await resolveCoordinatesBatch(
    [{ id: "busan", url: "https://www.google.com/maps?cid=99", placeId: "ChIJKnown" }],
    { apiKey: "test-key", fetcher, now: () => 5000 },
  );
  assert.equal(calledResolve, false);
  assert.equal(res.coordinates.length, 1);
  assert.equal(res.coordinates[0].lat, 35.1796);
});
