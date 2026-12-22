import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  blank,
  merge,
  Catalog,
  Place,
  publicCatalogQuest,
  State,
  ledger,
  total,
  migrate,
  visitXP,
} from "../src/model.ts";
import {
  recordTransition,
  trashQuest,
  restoreQuest,
} from "../src/lifecycle.ts";
import { purgeQuest, purgePlace } from "../src/entity-trash.ts";
import {
  discoverPlace,
  placeVisits,
  relatedPlaceIds,
  mapsLink,
} from "../src/geography.ts";
import { fold, normalizeTags, similar, searchAll } from "../src/search.ts";
import { mergeQuests, undoMerge } from "../src/quest-merge.ts";
import { categoryInfluence } from "../src/influence.ts";
import { readableFiles, csv } from "../src/export-data.ts";
import { simulate } from "../src/simulation.ts";
import { cleanCovers } from "../src/media-refs.ts";
const catalog = Catalog.parse(
  JSON.parse(fs.readFileSync("public/catalogue.json")),
);
const start = () => merge(blank(), catalog);
const v = (q, id) => ({
  id,
  q,
  base: 40,
  ordinal: 1,
  day: "2025-01-01",
  time: 1,
  photos: [],
  rating: 0,
  loc: "",
  note: "",
});
test("Recherche sans accents et tags canoniques réutilisables", () => {
  const d = start();
  d.visits = [
    { ...v(d.quests[0].id, "v"), note: "Café à Séoul", tags: ["cafe"] },
  ];
  assert.equal(fold(" CAFÉ   à Séoul "), "cafe a seoul");
  assert.deepEqual(normalizeTags([" Café ", "CAFE", "  cafe  "]), ["cafe"]);
  assert.equal(searchAll(d, "seoul").visits.length, 1);
  assert.equal(
    similar({ ...d.quests[0], id: "me-other" }, d.quests)[0].id,
    d.quests[0].id,
  );
});
test("Géographie : découverte explicite unique, parents et évaluations indépendants", () => {
  let d = start();
  d.places = [
    Place.parse({ id: "city", kind: "city", name: "Séoul", rating: 5 }),
    Place.parse({
      id: "district",
      kind: "district",
      name: "Hongdae",
      cityId: "city",
    }),
    Place.parse({
      id: "address",
      kind: "address",
      name: "Café",
      districtId: "district",
      cityId: "city",
      rating: 0,
    }),
  ];
  d = recordTransition(
    d,
    { ...d, visits: [{ ...v(d.quests[0].id, "v"), place: "address" }] },
    1,
  );
  assert.equal(d.places[0].discoveredAt, undefined);
  assert.equal(d.places[1].discoveredAt, undefined);
  assert.equal(placeVisits(d, "city").length, 1);
  assert.equal(d.places[0].rating, 5);
  const before = total(d);
  const n = recordTransition(d, discoverPlace(d, "address", 2), 2);
  assert.equal(total(n), before + 5);
  assert.equal(discoverPlace(n, "address", 3), n);
  assert.equal(n.geoEvents.length, 1);
  assert.deepEqual(ledger(n), n);
  assert.ok(mapsLink(n.places[0]).includes("api=1"));
  assert.equal(
    State.safeParse({
      ...d,
      places: d.places.map((p) =>
        p.id === "address" ? { ...p, cityId: "missing" } : p,
      ),
    }).success,
    false,
  );
});
test("Fusion sans gain, conservation des identifiants, photos, tags, rangs et récupération", () => {
  let d = start();
  const [a, b] = d.quests;
  d = recordTransition(
    d,
    {
      ...d,
      visits: [
        { ...v(a.id, "v1"), photos: ["p"], tags: ["cafe"], friend: "Ami" },
        { ...v(b.id, "v2"), rating: 20 },
      ],
      counters: { [a.id]: 1, [b.id]: 1 },
    },
    1,
  );
  d.tiers = [
    {
      id: "tier",
      title: "Test",
      c: 0,
      items: [
        { q: a.id, rank: "S" },
        { q: b.id, rank: "B" },
      ],
    },
  ];
  const score = total(d),
    snapshot = mergeQuests(d, a.id, b.id, 2);
  const after = recordTransition(d, snapshot, 2);
  after.revision = d.revision + 1;
  assert.equal(total(after), score);
  assert.deepEqual(
    after.visits.map((v) => v.id),
    ["v1", "v2"],
  );
  assert.equal(after.visits[0].photos[0], "p");
  assert.equal(after.visits[0].friend, "Ami");
  assert.deepEqual(after.tiers[0].items, [{ q: b.id, rank: "B" }]);
  assert.equal(after.events.at(-1).action, "merge");
  const restored = recordTransition(
    after,
    undoMerge(after, after.merges[0].id),
    3,
  );
  assert.equal(total(restored), score);
  assert.equal(restored.visits[0].q, a.id);
  assert.throws(() =>
    undoMerge({ ...after, revision: 99 }, after.merges[0].id),
  );
});
test("Couverture sans duplication et disparition propre d’une photo", () => {
  const d = start();
  d.quests[0].cover = "p";
  d.visits = [{ ...v(d.quests[0].id, "v"), photos: ["p"] }];
  assert.equal(cleanCovers(d).quests[0].cover, "p");
  d.visits = [];
  assert.equal(cleanCovers(d).quests[0].cover, undefined);
});
test("Exports pérennes conservent les relations, notes zéro et neutralisent les formules CSV", () => {
  const d = start();
  d.places = [
    Place.parse({
      id: "place",
      name: "=1+1",
      kind: "city",
      rating: 0,
      lat: 37,
      lng: 127,
    }),
  ];
  d.visits = [{ ...v(d.quests[0].id, "v"), place: "place" }];
  const files = readableFiles(d);
  assert.ok(files["adresses.csv"].includes("'=1+1"));
  assert.equal(JSON.parse(files["journal.json"])[0].place, "place");
  assert.deepEqual(
    JSON.parse(files["lieux.geojson"]).features[0].geometry.coordinates,
    [127, 37],
  );
});
test("Influence normalisée et simulation reproductible sans données personnelles", () => {
  let d = start();
  d.visits = [
    v(d.quests[0].id, "a"),
    { ...v(d.quests.find((q) => q.c === 1).id, "b"), base: 120 },
  ];
  assert.deepEqual(
    categoryInfluence(d, 0, "units")
      .slice(0, 2)
      .map((x) => +x.toFixed(2)),
    [0.5, 0.5],
  );
  const a = simulate({ weeks: 2, seed: 12, pace: 2 });
  assert.deepEqual(a, simulate({ weeks: 2, seed: 12, pace: 2 }));
  assert.equal(a.timeline.length, 2);
});
test("Migration ancienne conserve les XP sans découverte géographique rétroactive", () => {
  const d = start();
  d.visits = [v(d.quests[0].id, "v")];
  delete d.schema;
  delete d.places;
  delete d.geoEvents;
  delete d.merges;
  delete d.exports;
  const n = migrate(d);
  assert.equal(total(n), 48);
  assert.equal(n.schema, 6);
  assert.deepEqual(n.places, []);
  assert.deepEqual(n.geoEvents, []);
});

test("Catalogue public séparé des couvertures privées lors d’une restauration", () => {
  const d = start();
  const current = {
    ...d.quests[0],
    photos: ["private"],
    cover: "private",
    tags: ["prive"],
    friend: "Recommandation locale",
  };
  const clean = publicCatalogQuest(current);
  assert.equal(clean.photos, undefined);
  assert.equal(clean.cover, undefined);
  assert.equal(clean.tags, undefined);
  assert.equal(clean.friend, "");
  const result = merge(
    { ...d, version: 0 },
    { version: 1, items: [clean, ...d.quests.slice(1)] },
  );
  assert.equal(result.quests[0].cover, undefined);
  assert.equal(
    Catalog.safeParse({ version: 1, items: [current] }).success,
    false,
  );
});

test("Quête et lieu en corbeille : identifiants, photos, XP et liens conservés", () => {
  let d = start();
  const q = { ...d.quests[0], id: "me-trash", mine: true };
  d = recordTransition(
    d,
    {
      ...d,
      quests: [...d.quests, q],
      visits: [v(q.id, "trash-v")],
      places: [
        Place.parse({
          id: "trash-p",
          name: "Quartier fictif",
          kind: "district",
        }),
      ],
    },
    100,
  );
  d = recordTransition(d, discoverPlace(d, "trash-p", 101), 101);
  const score = total(d);
  const removed = recordTransition(d, trashQuest(d, q.id, 102), 102);
  assert.equal(removed.visits.length, 0);
  assert.equal(removed.trash[0].visit.id, "trash-v");
  assert.throws(() => purgeQuest(removed, q.id), /souvenirs/);
  const restored = recordTransition(removed, restoreQuest(removed, q.id), 103);
  assert.equal(total(restored), score);
  assert.equal(restored.visits[0].id, "trash-v");
  const hidden = recordTransition(
    restored,
    {
      ...restored,
      places: restored.places.map((p) => ({ ...p, deletedAt: 104 })),
    },
    104,
  );
  assert.equal(total(hidden), score - 20);
  const again = recordTransition(
    hidden,
    {
      ...hidden,
      places: hidden.places.map((p) => ({ ...p, deletedAt: undefined })),
    },
    105,
  );
  assert.equal(total(again), score);
  assert.equal(again.geoEvents.at(-1).action, "restoration");
  const purged = purgePlace(hidden, "trash-p");
  assert.equal(purged.places[0].name, "Lieu supprimé");
  assert.equal(total(ledger(purged)), score - 20);
});

test("Un quartier normalisé découvert sous deux identifiants ne double pas les XP", () => {
  let d = start();
  d.places = [
    Place.parse({
      id: "a",
      name: " Hóngdae ",
      kind: "district",
      city: "Séoul",
    }),
    Place.parse({ id: "b", name: "hongdae", kind: "district", city: "SEOUL" }),
  ];
  d = recordTransition(d, discoverPlace(d, "a", 100), 100);
  d = recordTransition(d, discoverPlace(d, "b", 101), 101);
  assert.equal(total(d), 20);
  assert.equal(d.places[1].geoXP, 0);
  assert.equal(d.geoEvents.at(-1).delta, 0);
});

test("Migration des étoiles : envie non réalisée et coup de cœur réalisé séparés sans perte", () => {
  const d = start();
  d.visits = [v(d.quests[0].id, "v")];
  d.stars = [d.quests[0].id, d.quests[1].id];
  delete d.hearts;
  const next = migrate(d);
  assert.deepEqual(next.stars, [d.quests[1].id]);
  assert.deepEqual(next.hearts, [d.quests[0].id]);
  assert.deepEqual(migrate(next), next);
});
