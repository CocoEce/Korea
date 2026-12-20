import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { blank, merge, Catalog, total } from "../src/model.ts";
import { categoryTiers, defaultTierId } from "../src/category-tiers.ts";
const catalog = Catalog.parse(
  JSON.parse(fs.readFileSync("public/catalogue.json")),
);
test("Cinq classements de catégorie prêts sans mutation ni XP", () => {
  const d = merge(blank(), catalog),
    before = JSON.stringify(d);
  assert.equal(categoryTiers(d).length, 5);
  assert.deepEqual(
    categoryTiers(d).map((t) => t.id),
    [0, 1, 2, 3, 4].map(defaultTierId),
  );
  assert.equal(JSON.stringify(d), before);
  assert.equal(total(d), 0);
});
test("Ajout automatique et rangs conservés sans toucher aux listes personnelles", () => {
  const d = merge(blank(), catalog),
    q = d.quests[0];
  d.visits = [
    {
      id: "v",
      q: q.id,
      ordinal: 1,
      base: 40,
      day: "2025-01-01",
      time: 1,
      photos: [],
      rating: null,
      loc: "",
      note: "",
    },
  ];
  let t = categoryTiers(d).find((t) => t.c === q.c);
  assert.deepEqual(t.items, [{ q: q.id, rank: "Non classé" }]);
  d.tiers = [
    { ...t, items: [{ q: q.id, rank: "S" }] },
    {
      id: "personal",
      title: "Classement fictif",
      c: q.c,
      items: [{ q: q.id, rank: "B" }],
    },
  ];
  assert.equal(categoryTiers(d).find((t) => t.c === q.c).items[0].rank, "S");
  assert.equal(d.tiers[1].items[0].rank, "B");
  const other = d.quests.find((x) => x.c === q.c && x.id !== q.id);
  d.visits.push({ ...d.visits[0], id: "v2", q: other.id });
  assert.deepEqual(categoryTiers(d).find((t) => t.c === q.c).items, [
    { q: q.id, rank: "S" },
    { q: other.id, rank: "Non classé" },
  ]);
});
