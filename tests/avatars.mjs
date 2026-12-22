import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { AVATARS, AVATAR_RULES, avatarAt } from "../src/avatar-config.ts";
import { chooseBranch, reconcileAvatars } from "../src/avatars.ts";
import { blank, migrate, ledger, total } from "../src/model.ts";
import { recordTransition } from "../src/lifecycle.ts";

const quest = (c = 0, id = "me-avatar") => ({
  id,
  c,
  d: 2,
  name: "Découverte fictive",
  mine: true,
  city: "",
  country: "",
  hint: "",
  friend: "",
  link: "",
});
const visit = (q, id = "v", base = 40) => ({
  id,
  q,
  base,
  ordinal: 1,
  time: 100,
  day: "2026-01-01",
  rating: null,
  photos: [],
  note: "",
  loc: "",
});
const fixtures = (events, c = 0) => ({
  ...blank(),
  quests: [quest(c)],
  events: events.map((e, i) => ({
    q: "me-avatar",
    c,
    at: 100 + i,
    reason: "gain",
    action: "realization",
    ...e,
  })),
});
const thresholds = Array.from({ length: 30 }, (_, i) => i * 10);

test("Banque finale : 21 fichiers exacts, 6 paliers, aucun avatar au niveau 30", () => {
  assert.equal(AVATARS.length, 21);
  assert.equal(new Set(AVATARS.map((a) => a.id)).size, 21);
  for (const a of AVATARS) {
    const bytes = fs.readFileSync("public/" + a.image);
    assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
  }
  assert.deepEqual(AVATAR_RULES.levels, [6, 11, 16, 21, 26]);
  for (let n = 1; n <= 5; n++)
    assert.equal(avatarAt([], n).name, "Tourisgnouf");
  assert.equal(
    AVATARS.find((a) => a.id === "level-16-culture").name,
    "Bougnouf de la DMZ",
  );
});

test("Influence 70/30 : inversion, périodes vides et égalités déterministes", () => {
  assert.equal(chooseBranch([100, 0, 0, 0], [0, 1, 0, 0]).branch, 1);
  assert.equal(chooseBranch([0, 0, 2, 0], [0, 0, 0, 0]).branch, 2);
  assert.equal(chooseBranch([0, 0, 0, 0], [0, 0, 0, 0]).branch, 0);
  assert.equal(chooseBranch([1, 1, 0, 0], [1, 1, 0, 0]).branch, 0);
});

test("Multi-paliers proratisés, Aventure vers Culture, timestamps stables", () => {
  const d = reconcileAvatars(fixtures([{ delta: 300 }], 2), "live", thresholds);
  assert.deepEqual(
    d.avatarChoices.map((c) => c.level),
    [6, 11, 16, 21, 26],
  );
  assert.ok(d.avatarChoices.every((c) => c.avatarId.endsWith("culture")));
  assert.ok(d.avatarChoices.every((c) => c.recent[2] === 1));
  assert.equal(avatarAt(d.avatarChoices, 30).name, "Empereur Bougnouf");
  assert.equal(avatarAt(d.avatarChoices, 10).name, "Gamsagnouf");
  assert.deepEqual(reconcileAvatars(d, "live", thresholds), d);
});

test("Avatars acquis persistants après corrections, refranchissement, fusion et reload", () => {
  let d = reconcileAvatars(
    fixtures([{ visit: "v", delta: 51 }]),
    "live",
    thresholds,
  );
  const first = d.avatarChoices[0];
  d = {
    ...d,
    events: [
      ...d.events,
      { ...d.events[0], at: 200, delta: -51, action: "deletion" },
      { ...d.events[0], at: 201, c: 1, delta: 51, action: "restoration" },
    ],
  };
  d = reconcileAvatars(d, "replay", thresholds);
  assert.deepEqual(d.avatarChoices, [first]);
  assert.equal(avatarAt(d.avatarChoices, 1).name, "Tourisgnouf");
  assert.equal(avatarAt(d.avatarChoices, 6).name, "Bibimgnouf");
  assert.deepEqual(
    reconcileAvatars(JSON.parse(JSON.stringify(d)), "replay", thresholds)
      .avatarChoices,
    [first],
  );
});

test("Migration historique déterministe sans inventer un instant de déblocage", () => {
  let d = blank();
  d.quests = [quest()];
  d.visits = [
    {
      ...visit("me-avatar", "v", 120),
      photos: ["p"],
      rating: 0,
      loc: "Séoul fictive",
      note: "Description fictive",
    },
  ];
  delete d.schema;
  delete d.rulesVersion;
  delete d.avatarChoices;
  const next = migrate(d);
  assert.equal(total(next), 216);
  assert.ok(next.avatarChoices.length >= 2);
  assert.ok(
    next.avatarChoices.every(
      (c) => c.source === "reconstruction" && c.at === null,
    ),
  );
  assert.deepEqual(migrate(next), next);
  assert.equal(ledger(next).events.length, next.events.length);
});

test("Journal append-only : identifiants stables, bonus idempotent et grandes corrections", () => {
  let d = blank();
  const q = quest();
  const next = { ...d, quests: [q], visits: [visit(q.id)] };
  d = recordTransition(d, next, 100);
  assert.equal(d.events[0].id, "xp-1-0");
  const enriched = { ...d, visits: d.visits.map((v) => ({ ...v, rating: 0 })) };
  const a = recordTransition(d, enriched, 101);
  const b = recordTransition(d, enriched, 101);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.events.slice(0, d.events.length), d.events);
  assert.equal(recordTransition(a, a, 102).events.length, a.events.length);
  const legacy = fixtures([{ delta: 1200, action: "migration" }]);
  assert.equal(legacy.events[0].delta, 1200);
});

test("Le moteur peut obtenir chacun des 21 avatars, sans branche verrouillée", () => {
  const ids = new Set(["tourisgnouf"]);
  for (const c of [0, 3, 1, 4]) {
    const d = reconcileAvatars(
      fixtures([{ delta: 1000 }], c),
      "live",
      thresholds,
    );
    for (const choice of d.avatarChoices) ids.add(choice.avatarId);
  }
  assert.equal(ids.size, 21);
});

test("Les bonus de complétude modifient le niveau sans ajouter d’influence", () => {
  let d = blank();
  const q = quest();
  d = recordTransition(d, { ...d, quests: [q], visits: [visit(q.id)] }, 100);
  const original = d.events.slice();
  const next = recordTransition(
    d,
    {
      ...d,
      visits: d.visits.map((v) => ({
        ...v,
        note: "Texte fictif",
        rating: 0,
        loc: "Adresse fictive",
        photos: ["p"],
      })),
    },
    101,
  );
  assert.equal(total(next), 72);
  assert.deepEqual(next.events.slice(0, original.length), original);
  const onlyBonus = reconcileAvatars(
    {
      ...next,
      events: next.events.map((e) => ({
        ...e,
        delta: e.action === "bonus" ? 1000 : e.delta,
      })),
    },
    "live",
    thresholds,
  );
  assert.ok(onlyBonus.avatarChoices.every((c) => c.historical[0] === 1));
  assert.ok(
    onlyBonus.avatarChoices
      .slice(1)
      .every((c) => c.recent.every((n) => n === 0)),
  );
});

test("Même timestamp : séquence globale stable entre géographie et expériences", () => {
  const d = fixtures([
    { delta: 40, visit: "v", sequence: 0 },
    { delta: 20, visit: "w", c: 3, sequence: 2 },
  ]);
  d.geoEvents = [
    {
      id: "geo",
      place: "p",
      delta: 10,
      at: 100,
      action: "discovery",
      sequence: 1,
    },
  ];
  d.events[1].at = 100;
  const result = reconcileAvatars(d, "live", thresholds);
  // Le lieu franchit le premier seuil (50) avant la réalisation Snack.
  assert.equal(result.avatarChoices[0].avatarId, "level-06-gastronomie");
  assert.deepEqual(
    reconcileAvatars(result, "replay", thresholds).avatarChoices,
    result.avatarChoices,
  );
});
