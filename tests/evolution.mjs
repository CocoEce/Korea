import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  merge,
  Catalog,
  migrate,
  ledger,
  total,
  visitXP,
  top,
  State,
} from "../src/model.ts";
import fs from "node:fs";
const catalog = Catalog.parse(
  JSON.parse(fs.readFileSync("public/catalogue.json")),
);
const visit = (ordinal, extra = {}) => ({
  id: "v" + ordinal,
  q: catalog.items[0].id,
  base: 40,
  ordinal,
  day: "2025-01-01",
  time: ordinal,
  loc: "",
  note: "",
  rating: null,
  photos: [],
  ...extra,
});
test("Répétitions, arrondi et bonus indépendants", () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((n) => visitXP(visit(n))),
    [40, 20, 10, 4, 0],
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((n) =>
      visitXP(
        visit(n, { loc: "Seoul", note: "Bon", rating: 0, photos: ["p"] }),
      ),
    ),
    [72, 36, 18, 7, 0],
  );
  assert.equal(visitXP(visit(1, { photos: ["p"] })), 52);
  assert.equal(visitXP(visit(1, { photos: ["p", "p2"] })), 52);
});
test("Ordre stable après antidatage, suppression et recalcul", () => {
  const d = merge(blank(), catalog);
  d.visits = [visit(1), visit(2, { day: "2024-01-01" }), visit(3)];
  d.counters[d.visits[0].q] = 3;
  const a = ledger(d);
  assert.equal(total(a), 70);
  const b = ledger(
    { ...a, visits: a.visits.filter((v) => v.ordinal !== 2) },
    100,
  );
  assert.equal(total(b), 50);
  assert.equal(b.events.at(-1).delta, -20);
  assert.deepEqual(ledger(b), b);
  assert.equal(visitXP(visit(b.counters[d.visits[0].q] + 1)), 4);
});
test("Migration ancienne sans gain et idempotence avec photos et favoris", () => {
  let d = merge(blank(), catalog);
  delete d.evolution;
  d.visits = [
    visit(1, { photos: ["p"] }),
    visit(2, { rating: 0, note: "Bon" }),
  ];
  d.stars = [d.quests[0].id, d.quests[1].id];
  const m = ledger(migrate(d));
  assert.equal(total(m), 64);
  assert.equal(m.visits[0].photos[0], "p");
  assert.deepEqual(m.stars, [d.quests[1].id]);
  assert.deepEqual(migrate(m), m);
  assert.deepEqual(ledger(m), m);
  const changed = ledger(
    {
      ...m,
      visits: m.visits.map((v) => (v.id === "v2" ? { ...v, loc: "Seoul" } : v)),
    },
    100,
  );
  assert.equal(total(changed), 68);
});
test("Top moyenne, zéro valide, absences ignorées, regroupement", () => {
  const d = merge(blank(), catalog);
  d.visits = [visit(1, { rating: 15 }), visit(2, { rating: 19 }), visit(3)];
  assert.equal(top(d)[0].average, 17);
  assert.equal(top(d)[0].count, 2);
  assert.equal(top(d).length, 1);
  d.visits = [visit(1, { rating: 0 }), visit(2)];
  assert.equal(top(d)[0].average, 0);
  d.visits = [visit(1)];
  assert.equal(top(d).length, 0);
});
test("Brouillons et tier lists sérialisables sans XP", () => {
  const d = merge(blank(), catalog);
  d.drafts = [
    { id: "draft", quest: d.quests[0], visit: visit(1, { photos: ["p"] }) },
  ];
  d.tiers = [
    {
      id: "t",
      title: "Mes plats",
      c: 0,
      items: [{ q: d.quests[0].id, rank: "S" }],
    },
  ];
  assert.equal(total(d), 0);
  assert.deepEqual(State.parse(JSON.parse(JSON.stringify(d))), d);
});
