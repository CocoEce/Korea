import test from "node:test";
import assert from "node:assert/strict";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import {
  matchTargetList,
  parseMapsCSV,
  readTargetArchives,
} from "../export-reader.mjs";
import { GEO_MASK, resolveCoordinatesBatch } from "../resolver.mjs";

async function makeZip(files) {
  const out = new Uint8ArrayWriter();
  const writer = new ZipWriter(out);
  for (const [name, content] of Object.entries(files)) {
    await writer.add(name, new TextReader(content));
  }
  await writer.close();
  return out.getData();
}

test("Extraction Data Portability : Gnouf + Gnouf à faire extraits, autres listes ignorées", async () => {
  const zipBytes = await makeZip({
    "Takeout/Enregistré/Gnouf.csv":
      "Title,URL\nCafé Bukchon,https://www.google.com/maps?cid=101\n",
    "Takeout/Enregistré/Gnouf à faire.csv":
      "Title,URL\nParc Hangang,https://www.google.com/maps?cid=202\n",
    "Takeout/Enregistré/Autres lieux.csv":
      "Title,URL\nIgnoré,https://www.google.com/maps?cid=999\n",
  });

  const fetcher = async () => ({
    ok: true,
    status: 200,
    headers: new Headers(),
    body: (async function* () {
      yield zipBytes;
    })(),
  });

  const lists = await readTargetArchives(
    ["https://storage.googleapis.com/archive-1.zip"],
    fetcher,
  );
  assert.equal(lists.length, 2);
  assert.equal(lists[0].id, "maps-gnouf");
  assert.equal(lists[0].items[0].name, "Café Bukchon");
  assert.equal(lists[1].id, "maps-gnouf-a-faire");
  assert.equal(lists[1].items[0].name, "Parc Hangang");
});

test("Hôte d'archive non officiel rejeté et liste manquante signalée", async () => {
  await assert.rejects(
    () => readTargetArchives(["https://evil.example/a.zip"]),
    /ARCHIVE_HOST_REJECTED/,
  );
  const emptyZip = await makeZip({
    "Takeout/Enregistré/Autre.csv": "Title,URL\nX,https://www.google.com/maps?cid=1\n",
  });
  await assert.rejects(
    () =>
      readTargetArchives(["https://storage.googleapis.com/a.zip"], async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: (async function* () {
          yield emptyZip;
        })(),
      })),
    /GNOUF_LIST_MISSING/,
  );
  assert.equal(matchTargetList("gnouf_a_faire.csv")?.id, "maps-gnouf-a-faire");
  assert.equal(
    parseMapsCSV("Title,URL\nLieu,https://www.google.com/maps?cid=42")[0].cid,
    "42",
  );
});

test("Pipeline URL → Place ID → Place Details Essentials (8 lieux en 9 requêtes)", async () => {
  const calls = [];
  const places = Array.from({ length: 8 }, (_, i) => ({
    id: `p-${i + 1}`,
    url: `https://www.google.com/maps/place/Lieu+${i + 1}/data=!4m2!3m1!1s0x357ca2c74dfbdf11:0x${i + 1}`,
  }));

  const fetcher = async (url, init) => {
    calls.push(url);
    if (url === "https://mapstools.googleapis.com/v1:resolveMapsUrls") {
      const body = JSON.parse(init.body);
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
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: placeId,
        location: { latitude: 37.55, longitude: 126.98 },
        attributions: [],
      }),
    };
  };

  const result = await resolveCoordinatesBatch(places, {
    apiKey: "test-key",
    fetcher,
    now: () => 1700000000000,
  });
  assert.equal(calls.length, 9);
  assert.equal(result.coordinates.length, 8);
  assert.equal(result.failures.length, 0);
});

test("Erreurs clé API absente, invalide ou API non activée signalées explicitement", async () => {
  await assert.rejects(
    () =>
      resolveCoordinatesBatch(
        [{ id: "p1", url: "https://www.google.com/maps?cid=1" }],
        { apiKey: "" },
      ),
    (err) => err.code === "RESOLVER_KEY_MISSING" && err.status === 503,
  );

  await assert.rejects(
    () =>
      resolveCoordinatesBatch(
        [{ id: "p1", url: "https://www.google.com/maps?cid=1" }],
        {
          apiKey: "bad-key",
          fetcher: async () => ({
            ok: false,
            status: 400,
            json: async () => ({
              error: {
                status: "INVALID_ARGUMENT",
                message: "API key not valid. Please pass a valid API key.",
                details: [{ reason: "API_KEY_INVALID" }],
              },
            }),
          }),
        },
      ),
    (err) => err.code === "MAPS_API_KEY_INVALID" && err.status === 403,
  );

  await assert.rejects(
    () =>
      resolveCoordinatesBatch(
        [{ id: "p1", url: "https://www.google.com/maps?cid=1" }],
        {
          apiKey: "restricted-key",
          fetcher: async () => ({
            ok: false,
            status: 403,
            json: async () => ({
              error: {
                status: "PERMISSION_DENIED",
                details: [{ reason: "SERVICE_DISABLED" }],
              },
            }),
          }),
        },
      ),
    (err) => err.code === "MAPS_API_NOT_ENABLED" && err.status === 403,
  );
});
