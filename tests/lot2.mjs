import test from "node:test";
import assert from "node:assert/strict";
import { blank, State, migrate, merge, visitXP } from "../src/model.ts";
import {
  effectiveVisit,
  experiencePreview,
  difficultyLocked,
} from "../src/experience-preview.ts";
import { initialQuestView, visibleQuests } from "../src/quest-view.ts";
const q = {
  id: "me-lot2",
  name: "Quête fictive",
  c: 0,
  d: 2,
  mine: true,
  city: "Séoul",
  country: "",
  hint: "",
  friend: "",
  link: "",
};
const v = {
  id: "visit1",
  q: q.id,
  base: 40,
  ordinal: 1,
  time: 100,
  day: "2026-12-01",
  photos: [],
  rating: null,
  loc: "",
  note: "",
};
test("Aperçu XP : enrichissement +12, total 52, rejeu zéro, retrait et note zéro", () => {
  const d = {
    ...blank(),
    quests: [q],
    visits: [v],
    counters: { [q.id]: 1 },
    bases: { [q.id]: 40 },
  };
  const enriched = { ...v, photos: ["photo"] };
  assert.equal(experiencePreview(d, q, enriched).delta, 12);
  assert.equal(experiencePreview(d, q, enriched).total, 52);
  const saved = { ...d, visits: [enriched] };
  assert.equal(experiencePreview(saved, q, enriched).delta, 0);
  assert.equal(experiencePreview(saved, q, v).delta, -12);
  assert.equal(experiencePreview(d, q, { ...v, rating: 0 }).delta, 8);
  assert.deepEqual(d.visits, [v]);
});
test("Aperçu et validation partagent base figée, ordinal et coefficients 100/50/25/10/10", () => {
  const d = {
    ...blank(),
    quests: [q],
    bases: { [q.id]: 40 },
    counters: { [q.id]: 0 },
  };
  const gains = [];
  for (let n = 1; n <= 5; n++) {
    const candidate = { ...v, id: "v" + n, base: 120, ordinal: 999 };
    const prepared = effectiveVisit(d, { ...q, d: 4 }, candidate, 100 + n);
    const preview = experiencePreview(d, { ...q, d: 4 }, candidate);
    assert.equal(prepared.ordinal, n);
    assert.equal(preview.total, visitXP(prepared));
    gains.push(preview.total);
    d.visits.push(prepared);
    d.counters[q.id] = n;
  }
  assert.deepEqual(gains, [40, 20, 10, 4, 4]);
  d.visits = [];
  assert.equal(difficultyLocked(d, q), true);
});
test("Crédits historiques et fusionnés : aperçu égal au véritable différentiel", () => {
  for (const old of [
    { ...v, legacyXP: 71, legacyBonus: 0.8 },
    { ...v, xpLock: { xp: 17, bonus: 0.2, scale: 15 } },
  ]) {
    const d = { ...blank(), quests: [q], visits: [old] };
    const next = { ...old, photos: ["p"], rating: 0 };
    assert.equal(
      experiencePreview(d, q, next).delta,
      visitXP(next) - visitXP(old),
    );
  }
});
test("Tris et filtres : dates connues sans inventer les anciennes, tag seul et difficulté zéro", () => {
  const d = {
    ...blank(),
    quests: [
      { ...q, id: "me-old", name: "Ancienne" },
      { ...q, id: "me-a", name: "Alpha", d: 0, addedAt: 20, tags: ["essai"] },
      { ...q, id: "me-z", name: "Zulu", d: 4, addedAt: 30 },
    ],
  };
  const before = JSON.stringify(d);
  assert.deepEqual(
    visibleQuests(d, initialQuestView).map((q) => q.id),
    ["me-z", "me-a", "me-old"],
  );
  assert.deepEqual(
    visibleQuests(d, { ...initialQuestView, sort: "name" }).map((q) => q.name),
    ["Alpha", "Ancienne", "Zulu"],
  );
  assert.deepEqual(
    visibleQuests(d, {
      ...initialQuestView,
      tag: "essai",
      difficulty: "0",
    }).map((q) => q.id),
    ["me-a"],
  );
  assert.equal(visibleQuests(d, { ...initialQuestView, sort: "xp" })[0].d, 4);
  assert.equal(JSON.stringify(d), before);
});
test("Métadonnée optionnelle : anciens états, sauvegardes et catalogue préservent date et difficulté personnalisée", () => {
  const base = { ...blank(), quests: [q] };
  assert.equal(migrate(base).quests[0].addedAt, undefined);
  const dated = { ...q, addedAt: 42 };
  assert.equal(
    State.parse(JSON.parse(JSON.stringify({ ...base, quests: [dated] })))
      .quests[0].addedAt,
    42,
  );
  const catalogQuest = {
    ...q,
    id: "kr-lot2",
    mine: false,
    customized: true,
    addedAt: 42,
  };
  const updated = merge(
    { ...blank(), quests: [catalogQuest], version: 1 },
    {
      version: 2,
      items: [
        { ...catalogQuest, customized: undefined, d: 0, addedAt: undefined },
      ],
    },
  );
  assert.equal(updated.quests[0].d, 2);
  assert.equal(updated.quests[0].addedAt, 42);
});
