import test from "node:test";
import assert from "node:assert/strict";
import { blank, migrate, State, total, Place } from "../src/model.ts";
import { recordTransition } from "../src/lifecycle.ts";
import { gnoufList } from "../src/maps-model.ts";
import { applyMapsSnapshot, snapshotFingerprint } from "../src/maps-sync.ts";
const item = (cid, extra = {}) => ({
  cid: String(cid),
  name: "Lieu fictif " + cid,
  url: "https://www.google.com/maps?cid=" + cid,
  sourceNote: "Note exportée fictive",
  ...extra,
});
const snapshot = (ids, generation = 1, extra = {}) => ({
  id: "export-" + generation,
  generation,
  at: generation * 1000,
  complete: true,
  origin: "google-export",
  lists: [
    {
      id: "maps-gnouf",
      sourceName: "Gnouf",
      items: ids.map((x) => (typeof x === "object" ? x : item(x))),
    },
  ],
  ...extra,
});
const apply = async (d, s) =>
  recordTransition(
    d,
    applyMapsSnapshot(d, s, await snapshotFingerprint(s)),
    s.at,
  );
test("Premier import réel simulé, doublons, rejeu identique et paliers en attente", async () => {
  const s = snapshot([...Array.from({ length: 193 }, (_, i) => i + 1), 1, 2]);
  const d = await apply(blank(), s);
  assert.equal(total(d), 1930);
  assert.equal(d.places.length, 193);
  assert.deepEqual(d.maps.lastCounts, {
    added: 193,
    removed: 0,
    unique: 193,
    duplicates: 2,
  });
  assert.deepEqual(d.pendingEvolutions, [6, 11]);
  assert.equal(d.avatarChoices.length, 0);
  assert.deepEqual(await apply(d, s), d);
  assert.deepEqual(migrate(d), d);
  State.parse(d);
});
test("Retrait complet, conservation annotations/photos/souvenirs puis réajout sans cumul", async () => {
  let d = await apply(blank(), snapshot([1, 2]));
  const p = d.places[0];
  p.rating = 0;
  p.note = "Personnel";
  p.photos = ["photo-fictive"];
  d = await apply(d, snapshot([2], 2));
  assert.equal(total(d), 10);
  assert.equal(d.maps.lastCounts.removed, 1);
  assert.equal(d.places[0].note, "Personnel");
  assert.equal(d.places[0].rating, 0);
  assert.deepEqual(d.places[0].photos, ["photo-fictive"]);
  d = await apply(d, snapshot([1, 2], 3));
  assert.equal(total(d), 20);
  assert.equal(d.places[0].id, p.id);
  assert.equal(
    d.geoEvents.reduce((s, e) => s + e.delta, 0),
    20,
  );
  assert.equal(d.places[0].note, "Personnel");
});
test("Plusieurs listes, une identité/une récompense et aucune suppression si liste manquante", async () => {
  const d = {
    ...blank(),
    maps: {
      ...blank().maps,
      lists: [
        gnoufList(),
        {
          ...gnoufList(),
          id: "maps-other",
          name: "Autre",
          sourceName: "Autre",
        },
      ],
    },
  };
  const s = snapshot([1], 1);
  s.lists.push({
    id: "maps-other",
    sourceName: "Autre",
    items: [item(1), item(2)],
  });
  const imported = await apply(d, s);
  assert.equal(total(imported), 20);
  assert.equal(imported.maps.lastCounts.duplicates, 1);
  await assert.rejects(
    apply(imported, snapshot([], 2)),
    /liste connectée manque/,
  );
  const next = snapshot([], 2);
  next.lists.push({
    id: "maps-other",
    sourceName: "Autre",
    items: [item(1), item(2)],
  });
  assert.equal(total(await apply(imported, next)), 20);
});
test("Import incomplet/erreur, export ancien et reçu contradictoire ne modifient rien", async () => {
  const d = await apply(blank(), snapshot([1]));
  const before = JSON.stringify(d);
  await assert.rejects(
    apply(d, snapshot([], 2, { complete: false })),
    /incomplet/,
  );
  await assert.rejects(apply(d, snapshot([2], 1)), /contenu différent/);
  await assert.rejects(
    apply(d, snapshot([], 1, { id: "stale" })),
    /plus ancien/,
  );
  assert.equal(JSON.stringify(d), before);
});
test("Secours manuel : ajout seulement, absence de retrait et aucun GPS inventé", async () => {
  let d = await apply(blank(), snapshot([1]));
  d = await apply(d, snapshot([2], 2, { origin: "manual", complete: false }));
  assert.equal(total(d), 20);
  assert.ok(d.places.every((p) => p.lat === null && p.lng === null));
  assert.equal(d.maps.lastCounts.removed, 0);
});
test("CID et Place ID reliés sans fusion par nom ; rapprochement ambigu bloqué", async () => {
  let d = await apply(
    blank(),
    snapshot([item(1, { placeId: "abc" }), item(2, { name: "Lieu fictif 1" })]),
  );
  assert.equal(d.places.length, 2);
  d = await apply(d, snapshot([item(1, { placeId: "abc" })], 2));
  assert.equal(total(d), 10);
  const conflict = snapshot([item(2, { placeId: "abc" })], 3);
  await assert.rejects(apply(d, conflict), /ambiguë/);
});
test("Carnet manuel préservé et double crédit bloqué sur identité Google forte", async () => {
  const p = Place.parse({
    id: "old",
    name: "Ancienne adresse",
    kind: "address",
    google: item(1).url,
    geoXP: 5,
    discoveredAt: 1,
  });
  const d = {
    ...blank(),
    places: [p],
    geoEvents: [
      { id: "old-credit", place: p.id, delta: 5, at: 1, action: "discovery" },
    ],
  };
  await assert.rejects(apply(d, snapshot([1])), /migration/);
  assert.equal(total(d), 5);
  const s = snapshot([1]),
    f = await snapshotFingerprint(s);
  const imported = recordTransition(
    d,
    applyMapsSnapshot(d, s, f, { migrateManual: true }),
    s.at,
  );
  assert.equal(total(imported), 10);
  assert.equal(imported.places[0].id, p.id);
  assert.deepEqual(
    imported.geoEvents.map((e) => e.delta),
    [5, -5, 10],
  );
  assert.equal(imported.geoEvents[0].source, "manual");
  assert.equal(imported.geoEvents[2].source, "google-maps");
});
test("Ancienne sauvegarde : ajout du modèle sans changement d’XP ni des choix", () => {
  const old = blank();
  delete old.maps;
  old.schema = 6;
  const d = migrate(old);
  assert.deepEqual(d.maps.records, []);
  assert.equal(total(d), 0);
  assert.deepEqual(d.avatarChoices, []);
});
