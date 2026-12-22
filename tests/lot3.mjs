import test from "node:test";
import assert from "node:assert/strict";
import { blank } from "../src/model.ts";
import {
  filterMemories,
  initialMemoryFilters,
  memorySections,
  rankedMemories,
  sortMemories,
  mergeTierProjection,
} from "../src/memory-view.ts";
const q = (id, c = 0) => ({
  id,
  name: "Quête fictive " + id,
  c,
  d: 0,
  mine: true,
  city: "Séoul",
  country: "Corée",
  friend: "",
  hint: "",
  link: "",
});
const v = (id, q, day, rating) => ({
  id,
  q,
  day,
  rating,
  base: 10,
  time: Number(id.slice(1)),
  ordinal: 1,
  photos: [],
  loc: "",
  note: "",
});
const d = {
  ...blank(),
  quests: [q("me-a"), q("me-b", 1), q("me-c")],
  visits: [
    v("v1", "me-a", "2025-12-10", 0),
    v("v2", "me-a", "2026-01-03", 20),
    v("v3", "me-a", "2026-01-16", null),
    v("v4", "me-b", "2026-01-12", 12),
    v("v5", "me-c", "2026-01-08", null),
  ],
  hearts: ["me-a"],
};
test("Journal : mois chronologiques, regroupement mensuel et conservation de chaque visite", () => {
  const before = JSON.stringify(d),
    sections = memorySections(d, d.visits, "date");
  assert.deepEqual(
    sections.map((s) => s.key),
    ["2026-01", "2025-12"],
  );
  assert.equal(
    sections[0].groups.find((g) => g.q.id === "me-a").visits.length,
    2,
  );
  assert.equal(
    sections.flatMap((s) => s.groups.flatMap((g) => g.visits)).length,
    5,
  );
  assert.equal(JSON.stringify(d), before);
});
test("Filtres communs : ville de quête avec lieu vide, accents, tag, jour et cœurs", () => {
  assert.equal(
    filterMemories(d, { ...initialMemoryFilters, city: "seoul" }).length,
    5,
  );
  assert.equal(
    filterMemories(d, { ...initialMemoryFilters, query: "seoul" }).length,
    5,
  );
  assert.equal(
    filterMemories(d, { ...initialMemoryFilters, hearts: true }).length,
    3,
  );
  assert.equal(
    filterMemories(d, {
      ...initialMemoryFilters,
      category: 1,
      date: "2026-01-12",
    }).length,
    1,
  );
  const tagged = {
    ...d,
    visits: d.visits.map((v) =>
      v.id === "v2" ? { ...v, tags: ["essai"] } : v,
    ),
  };
  assert.equal(
    filterMemories(tagged, { ...initialMemoryFilters, tag: "essai" })[0].id,
    "v2",
  );
});
test("Top : moyenne des notes affichées, zéro conservé, absence exclue", () => {
  assert.deepEqual(
    rankedMemories(d, d.visits).map((g) => [g.q.id, g.average]),
    [
      ["me-b", 12],
      ["me-a", 10],
    ],
  );
  assert.equal(
    rankedMemories(
      d,
      filterMemories(d, { ...initialMemoryFilters, date: "2025-12-10" }),
    )[0].average,
    0,
  );
});
test("Tris : zéro avant absence, catégories et dates, sans mutation", () => {
  const before = JSON.stringify(d.visits);
  assert.deepEqual(
    sortMemories(d, d.visits, "rating").map((v) => v.rating),
    [20, 12, 0, null, null],
  );
  assert.deepEqual(
    memorySections(d, d.visits, "category").map((s) => s.key),
    ["0", "1"],
  );
  assert.equal(JSON.stringify(d.visits), before);
});
test("Tier list filtrée : rangs masqués conservés, réordre, retrait et ajout visibles", () => {
  const original = [
    { q: "a", rank: "A" },
    { q: "hidden", rank: "B" },
    { q: "c", rank: "C" },
  ];
  const before = JSON.stringify(original),
    scope = new Set(["a", "c", "new"]);
  assert.deepEqual(
    mergeTierProjection(
      original,
      [
        { q: "c", rank: "S" },
        { q: "a", rank: "A" },
      ],
      scope,
    ),
    [
      { q: "c", rank: "S" },
      { q: "hidden", rank: "B" },
      { q: "a", rank: "A" },
    ],
  );
  assert.deepEqual(
    mergeTierProjection(
      original,
      [
        { q: "a", rank: "S" },
        { q: "new", rank: "A" },
      ],
      scope,
    ).map((x) => x.q),
    ["a", "hidden", "new"],
  );
  assert.equal(JSON.stringify(original), before);
});
