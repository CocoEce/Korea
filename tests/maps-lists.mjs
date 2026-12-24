import test from "node:test";
import assert from "node:assert/strict";
import { blank, total } from "../src/model.ts";
import { csvMapsItems, matchMapsListName } from "../src/maps-files.ts";
import {
  applyMapsSnapshot,
  mapsURL,
  snapshotFingerprint,
} from "../src/maps-sync.ts";
import { clusterPoints } from "../src/maps-clusters.ts";

test("Regroupement (clusters) au dézoom et séparation au zoom élevé", () => {
  const pts = [
    { id: "1", name: "Bukchon A", lat: 37.5826, lng: 126.983, variant: "primary" },
    { id: "2", name: "Bukchon B", lat: 37.5828, lng: 126.9832, variant: "primary" },
    { id: "3", name: "Busan", lat: 35.1796, lng: 129.0756, variant: "primary" },
  ];
  const lowZoom = clusterPoints(pts, 10);
  assert.equal(lowZoom.length, 2);
  assert.equal(lowZoom.flat().length, 3);
  assert.ok(lowZoom.some((g) => g.length === 2));

  const highZoom = clusterPoints(pts, 17);
  assert.equal(highZoom.length, 3);
});

test("Reconnaissance des noms de fichiers Gnouf et Gnouf à faire (accents, casse, chemins ZIP)", () => {
  assert.deepEqual(matchMapsListName("Gnouf.csv"), {
    id: "maps-gnouf",
    sourceName: "Gnouf",
  });
  assert.deepEqual(matchMapsListName("Takeout/Enregistré/Gnouf à faire.csv"), {
    id: "maps-gnouf-a-faire",
    sourceName: "Gnouf à faire",
  });
  assert.deepEqual(matchMapsListName("gnouf_a_faire.CSV"), {
    id: "maps-gnouf-a-faire",
    sourceName: "Gnouf à faire",
  });
  assert.equal(matchMapsListName("Road trip.csv"), null);
  assert.equal(matchMapsListName("Fait.csv"), null);
});

test("Parseur CSV Maps : CID, coordonnées explicites, !3d!4d et exclusion du centre @lat,lng", () => {
  const rows = csvMapsItems(
    [
      "Title,URL,Latitude,Longitude",
      '"Café Séoul","https://www.google.com/maps?cid=123456&x=@36.5,127.8",,',
      '"Palais Gyeongbokgung","https://www.google.com/maps/place/Test/data=!3m1!4b1!4m5!3m4!1s0x357ca2c74dfbdf11:0x1!8m2!3d37.579617!4d126.977041",,',
      '"Marché Gwangjang","https://www.google.com/maps?cid=999",37.5700,126.9997',
    ].join("\n"),
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].cid, "123456");
  assert.equal(rows[0].coordinates, undefined);
  assert.deepEqual(rows[1].coordinates, {
    lat: 37.579617,
    lng: 126.977041,
    source: "maps-url",
  });
  assert.deepEqual(rows[2].coordinates, {
    lat: 37.57,
    lng: 126.9997,
    source: "csv",
  });
});

test("URL non Google Maps rejetée strictement", () => {
  assert.throws(() => mapsURL("https://example.com/maps?cid=1"));
  assert.throws(() => mapsURL("javascript:alert(1)"));
  assert.equal(
    mapsURL("https://www.google.com/maps?cid=1"),
    "https://www.google.com/maps?cid=1",
  );
});

test("Import multi-listes Gnouf + Gnouf à faire : dédoublonnage, actualisation additive et zéro impact XP", async () => {
  const start = blank();
  const snap1 = {
    id: "import-1",
    generation: 1,
    at: 1000,
    complete: false,
    origin: "manual",
    lists: [
      {
        id: "maps-gnouf",
        sourceName: "Gnouf",
        items: [
          {
            cid: "101",
            name: "Café Bukchon",
            url: "https://www.google.com/maps?cid=101",
            coordinates: { lat: 37.5826, lng: 126.983, source: "csv" },
          },
          {
            cid: "102",
            name: "Namsan Tower",
            url: "https://www.google.com/maps?cid=102",
            coordinates: { lat: 37.5512, lng: 126.9882, source: "csv" },
          },
        ],
      },
      {
        id: "maps-gnouf-a-faire",
        sourceName: "Gnouf à faire",
        items: [
          {
            cid: "102",
            name: "Namsan Tower",
            url: "https://www.google.com/maps?cid=102",
          },
          {
            cid: "103",
            name: "Parc Hangang",
            url: "https://www.google.com/maps?cid=103",
            coordinates: { lat: 37.5283, lng: 126.9342, source: "csv" },
          },
        ],
      },
    ],
  };

  const fp1 = await snapshotFingerprint(snap1);
  const d1 = applyMapsSnapshot(start, snap1, fp1);

  assert.equal(d1.maps.places.length, 3);
  assert.equal(d1.maps.lastCounts?.duplicates, 1);
  assert.equal(d1.maps.lastCounts?.byList["maps-gnouf"], 2);
  assert.equal(d1.maps.lastCounts?.byList["maps-gnouf-a-faire"], 2);
  // Namsan Tower présent dans les deux listes sans doublon et conserve ses coordonnées
  const namsan = d1.maps.places.find((p) => p.aliases.includes("cid:102"));
  assert.deepEqual(namsan?.lists.sort(), ["maps-gnouf", "maps-gnouf-a-faire"]);
  assert.equal(namsan?.lat, 37.5512);
  // Zéro impact sur les XP ou les lieux manuels
  assert.equal(total(d1), 0);
  assert.equal(d1.places.length, 0);
  assert.equal(d1.geoEvents.length, 0);

  // Rejeu exact idempotent
  const d1Replay = applyMapsSnapshot(d1, snap1, fp1);
  assert.equal(d1Replay, d1);

  // Actualisation uniquement de « Gnouf » avec un nouveau lieu : ne perd ni les lieux précédents ni « Gnouf à faire »
  const snap2 = {
    id: "import-2",
    generation: 2,
    at: 2000,
    complete: false,
    origin: "manual",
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
          {
            cid: "104",
            name: "Hongdae Street",
            url: "https://www.google.com/maps?cid=104",
            coordinates: { lat: 37.5563, lng: 126.922, source: "csv" },
          },
        ],
      },
    ],
  };
  const fp2 = await snapshotFingerprint(snap2);
  const d2 = applyMapsSnapshot(d1, snap2, fp2);

  assert.equal(d2.maps.places.length, 4);
  assert.equal(d2.maps.lastCounts?.added, 1);
  assert.equal(d2.maps.lastCounts?.updated, 1);
  assert.equal(d2.maps.lastCounts?.byList["maps-gnouf"], 3);
  assert.equal(d2.maps.lastCounts?.byList["maps-gnouf-a-faire"], 2);
  // Café Bukchon garde son ID stable et ses coordonnées précédentes
  const bukchon1 = d1.maps.places.find((p) => p.aliases.includes("cid:101"));
  const bukchon2 = d2.maps.places.find((p) => p.aliases.includes("cid:101"));
  assert.equal(bukchon2?.id, bukchon1?.id);
  assert.equal(bukchon2?.lat, 37.5826);
});
