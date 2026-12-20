import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  merge,
  Catalog,
  total,
  ledger,
  validationBase,
  visitXP,
  migrate,
} from "../src/model.ts";
import {
  recordTransition,
  moveToTrash,
  restoreVisit,
} from "../src/lifecycle.ts";
import fs from "node:fs";
const catalog = Catalog.parse(
  JSON.parse(fs.readFileSync("public/catalogue.json")),
);
const v = {
  id: "v",
  q: catalog.items[0].id,
  base: 40,
  ordinal: 1,
  time: 1,
  day: "2025-01-01",
  photos: [],
  rating: null,
  loc: "",
  note: "",
};
test("Les cinq difficultés à la première validation et répétitions", () => {
  let d = merge(blank(), catalog);
  for (let i = 0; i < 5; i++) {
    const q = { ...d.quests[0], d: i };
    assert.equal(validationBase(d, q), [10, 20, 40, 80, 120][i]);
    assert.equal(
      visitXP({ ...v, base: validationBase(d, q), ordinal: 2 }),
      [5, 10, 20, 40, 60][i],
    );
  }
  d.visits = [v];
  assert.equal(validationBase(d, { ...d.quests[0], d: 4 }), 40);
});
test("Corbeille, restauration, bonus et transfert de catégorie sans gain", () => {
  let d = merge(blank(), catalog);
  let n = recordTransition(d, { ...d, visits: [v] }, 10);
  assert.equal(n.events.at(-1).action, "realization");
  assert.equal(total(n), 40);
  let b = recordTransition(n, { ...n, visits: [{ ...v, rating: 0 }] }, 20);
  assert.equal(b.events.at(-1).action, "bonus");
  assert.equal(total(b), 48);
  let t = recordTransition(b, moveToTrash(b, { ...b, visits: [] }, 30), 30);
  assert.equal(total(t), 0);
  assert.equal(t.trash[0].visit.id, "v");
  let r = recordTransition(t, restoreVisit(t, "v"), 40);
  assert.equal(total(r), 48);
  assert.equal(r.events.at(-1).action, "restoration");
  const c = recordTransition(
    r,
    { ...r, quests: r.quests.map((q) => (q.id === v.q ? { ...q, c: 2 } : q)) },
    50,
  );
  assert.equal(total(c), 48);
  assert.deepEqual(
    c.events.slice(-2).map((e) => [e.delta, e.action]),
    [
      [-48, "category"],
      [48, "category"],
    ],
  );
  assert.deepEqual(ledger(c), c);
});
test("Migration v2 sans modification des points", () => {
  const d = merge(blank(), catalog);
  d.visits = [v];
  delete d.trash;
  const m = migrate(d);
  assert.deepEqual(m.trash, []);
  assert.equal(total(m), 40);
  assert.deepEqual(migrate(m), m);
});

test("La base initiale survit à la purge de tous les souvenirs", () => {
  let d = merge(blank(), catalog);
  d.visits = [v];
  d = migrate(d);
  d.visits = [];
  d.trash = [];
  assert.equal(validationBase(d, { ...d.quests[0], d: 4 }), 40);
});
