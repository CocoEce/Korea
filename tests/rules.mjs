import test from "node:test";
import assert from "node:assert/strict";
import {
  oldXP as xp,
  migrate,
  blank,
  merge,
  Catalog,
  level,
  threshold,
  due,
  total,
} from "../src/model.ts";
import fs from "node:fs";
const catalog = Catalog.parse(
  JSON.parse(fs.readFileSync("public/catalogue.json")),
);
const v = {
  q: catalog.items[0].id,
  base: 40,
  photos: [],
  rating: null,
  loc: "",
  note: "",
};
test("Base créditée une seule fois", () => assert.equal(xp([v, v]), 40));
test("0 sur 20 compte comme une évaluation", () =>
  assert.equal(xp([{ ...v, rating: 0 }]), 48));
test("Les bonus se complètent entre souvenirs sans doubler", () => {
  let a = { ...v, photos: ["a", "b"], loc: "Suwon" },
    b = { ...v, rating: 10, note: "Bon" };
  assert.equal(xp([a, b, a, b]), 72);
  assert.equal(xp([b]), 52);
  assert.equal(xp([]), 0);
});
test("Rétrogradation et seuils", () => {
  for (let i = 2; i <= 30; i++) {
    assert.equal(level(threshold(i)), i);
    assert.equal(level(threshold(i) - 1), i - 1);
  }
  assert.equal(level(99999), 30);
});
test("Mise à jour, archivage et conservation des ajouts", () => {
  let d = merge(blank(), catalog);
  d.visits.push(v);
  d.quests.push({ ...d.quests[1], id: "me-test", mine: true });
  let r = merge(d, { version: 2, items: catalog.items.slice(1) });
  assert.equal(total(r), 40);
  assert.ok(r.quests.find((x) => x.id === v.q).archived);
  assert.ok(r.quests.some((x) => x.mine));
  assert.equal(merge(r, catalog), r);
});
test("Refus des identifiants dupliqués", () =>
  assert.equal(
    Catalog.safeParse({
      ...catalog,
      items: [...catalog.items, catalog.items[0]],
    }).success,
    false,
  ));
test("Rappel après quinze jours de modifications", () => {
  assert.equal(due(blank()), false);
  assert.equal(due({ ...blank(), since: 1 }, 15 * 86400000 + 1), true);
});
import { ledger, State } from "../src/model.ts";
test("Migration, dates inversées, répétition et correction", () => {
  const d = merge(blank(), catalog);
  delete d.events;
  delete d.revision;
  d.visits = [
    { ...v, id: "b", day: "2025-01-01", time: 200, rating: 0 },
    { ...v, id: "a", day: "2025-03-01", time: 100 },
  ];
  delete d.evolution;
  const m = ledger(migrate(d));
  assert.deepEqual(
    m.events.map((e) => [e.at, e.delta]),
    [
      [100, 40],
      [200, 8],
    ],
  );
  assert.deepEqual(ledger(m), m);
  const n = ledger({ ...m, visits: m.visits.filter((v) => v.id !== "b") }, 300);
  assert.equal(n.events.at(-1).delta, -8);
  assert.equal(total(n), 40);
  assert.equal(
    merge(n, {
      version: catalog.version + 1,
      items: catalog.items.map((q) => ({ ...q, c: (q.c + 1) % 5 })),
    }).quests[0].c,
    catalog.items[0].c,
  );
});
