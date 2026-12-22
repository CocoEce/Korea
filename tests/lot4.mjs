import test from "node:test";
import assert from "node:assert/strict";
import { PROFILES, PROGRESSION } from "../src/progression-config.ts";
import {
  simulateProgression,
  compareProgression,
} from "../src/progression-simulation.ts";
import { GAME } from "../src/game-config.ts";
import { blank, total, Place } from "../src/model.ts";
import { reconcileAvatars } from "../src/avatars.ts";
import { avatarAt } from "../src/avatar-config.ts";
import { newLiveUnlocks } from "../src/evolution-events.ts";
import {
  recordTransition,
  moveToTrash,
  restoreVisit,
} from "../src/lifecycle.ts";

test("Huit profils et quatre courbes reproductibles, seuils vivants inchangés", () => {
  const before = structuredClone(GAME),
    a = compareProgression();
  assert.deepEqual(a, compareProgression());
  assert.equal(a.length, 8);
  assert.ok(a.every((r) => r.curves.length === 4));
  assert.deepEqual(GAME, before);
  assert.equal(GAME.thresholds.at(-1), 10000);
  for (const curve of PROGRESSION.curves) {
    assert.equal(curve.thresholds[0], 0);
    assert.equal(curve.thresholds.length, 30);
    assert.equal(curve.thresholds.at(-1), curve.final);
    assert.ok(
      curve.thresholds.every((n, i) => !i || n > curve.thresholds[i - 1]),
    );
  }
});
test("Soldes et mois cohérents, Maps ne modifie pas le flux d’expériences", () => {
  const balanced = simulateProgression(PROFILES[1]),
    maps = simulateProgression(PROFILES[6]);
  assert.equal(balanced.final.questXP, maps.final.questXP);
  assert.deepEqual(balanced.final.units, maps.final.units);
  assert.equal(
    balanced.final.xp,
    balanced.final.questXP + balanced.final.mapsXP,
  );
  assert.equal(balanced.final.mapsXP, (193 + 26 * 2) * 10);
  assert.equal(
    balanced.final.categoryXP.reduce((n, x) => n + x, 0),
    balanced.final.questXP,
  );
  assert.equal(
    balanced.curves[2].weekly.reduce((n, p) => n + p.gain, 0),
    balanced.final.xp,
  );
  assert.equal(balanced.curves[2].finalWeek, 21);
  assert.equal(balanced.curves[2].months.length, 6);
  assert.equal(balanced.curves[2].months.at(-1).xp, balanced.final.xp);
  assert.ok(maps.curves[2].finalWeek < 21);
  assert.deepEqual(
    simulateProgression(PROFILES[1], { start: "2027-01-31" }).curves[2]
      .months[0].day,
    "2027-02-27",
  );
});
test("Absence d’activité, hypothèses invalides et aucune date inventée après le séjour", () => {
  const r = simulateProgression(
    { ...PROFILES[0], pace: 0, maps: 0 },
    { initialMaps: 0 },
  );
  assert.equal(r.final.xp, 0);
  assert.ok(
    r.curves.every(
      (c) => c.finalDay === null && c.evolutions.every((e) => e.day === null),
    ),
  );
  for (const options of [
    { start: "2027-02-30" },
    { initialMaps: -1 },
    { mapsInfluence: NaN },
  ])
    assert.throws(() => simulateProgression(PROFILES[1], options));
  assert.throws(() => simulateProgression({ ...PROFILES[1], pace: 101 }));
});
function influenceFixture() {
  const d = blank();
  d.quests = [];
  d.events = [];
  for (let i = 0; i < 6; i++) {
    const q = {
      id: "me-influence-" + i,
      name: "Fictif",
      c: i === 5 ? 1 : 0,
      d: i === 5 ? 4 : 0,
      hint: "",
      city: "",
      country: "",
      friend: "",
      link: "",
      mine: true,
    };
    const v = {
      id: "v-" + i,
      q: q.id,
      base: i === 5 ? 120 : 10,
      ordinal: 1,
      time: i + 1,
      day: "2027-01-01",
      rating: null,
      photos: [],
      note: "",
      loc: "",
    };
    d.quests.push(q);
    d.visits.push(v);
    d.events.push({
      visit: v.id,
      q: q.id,
      c: q.c,
      at: v.time,
      delta: v.base,
      action: "realization",
      reason: "gain",
    });
  }
  return d;
}
test("La comparaison brute/unités/racine emploie bien la méthode demandée", () => {
  const d = influenceFixture(),
    thresholds = Array.from({ length: 30 }, (_, i) => i * 32);
  assert.equal(
    reconcileAvatars(d, "replay", thresholds, "raw").avatarChoices[0].avatarId,
    "level-06-culture",
  );
  assert.equal(
    reconcileAvatars(d, "replay", thresholds, "units").avatarChoices[0]
      .avatarId,
    "level-06-gastronomie",
  );
  assert.equal(
    reconcileAvatars(d, "replay", thresholds, "sqrt").avatarChoices[0].avatarId,
    "level-06-gastronomie",
  );
});
test("Import massif : Culture plafonnée, fenêtres vides et branches spécialisées", () => {
  const d = influenceFixture();
  d.geoEvents = [
    { place: "sim-geo", at: 100, delta: 100000, action: "discovery" },
  ];
  d.places = [
    Place.parse({
      id: "sim-geo",
      name: "Maps fictif",
      kind: "address",
      source: "google-maps",
      discoveredAt: 100,
      geoXP: 100000,
    }),
  ];
  const thresholds = Array.from({ length: 30 }, (_, i) => i * 5000);
  const result = reconcileAvatars(d, "replay", thresholds, "units", {
    geography: 0.05,
    geographyCap: 0.1,
  });
  assert.equal(result.avatarChoices[0].avatarId, "level-06-gastronomie");
  const empty = reconcileAvatars(
    { ...blank(), geoEvents: d.geoEvents },
    "replay",
    thresholds,
    "units",
    { geography: 0.05, geographyCap: 0.1 },
  );
  assert.equal(empty.avatarChoices.length, 0);
  assert.deepEqual(empty.pendingEvolutions, [6, 11, 16, 21]);
  const branches = compareProgression()
    .filter((r) => ["food", "snack", "culture", "local"].includes(r.profile.id))
    .map((r) => {
      const score = r.curves[2].evolutions.at(-1).score;
      return score.indexOf(Math.max(...score));
    });
  assert.deepEqual(branches, [0, 1, 2, 3]);
});
test("Révélation seulement après nouveau choix live, pas après restauration ou import", () => {
  const prev = blank(),
    fixture = influenceFixture();
  const thresholds = Array.from({ length: 30 }, (_, i) => i * 5);
  let d = recordTransition(prev, fixture, 1000, thresholds);
  const choices = structuredClone(d.avatarChoices);
  assert.ok(newLiveUnlocks(prev, d).length > 0);
  assert.deepEqual(newLiveUnlocks(prev, d, true), []);
  assert.deepEqual(newLiveUnlocks(d, reconcileAvatars(d)), []);
  const removed = moveToTrash(d, { ...d, visits: [] }, 2000);
  const lower = recordTransition(d, removed, 2000);
  assert.equal(total(lower), 0);
  assert.equal(avatarAt(lower.avatarChoices, 1).name, "Tourisgnouf");
  assert.deepEqual(lower.avatarChoices, choices);
  d = lower;
  for (const v of fixture.visits) {
    const restored = recordTransition(d, restoreVisit(d, v.id), 3000);
    assert.deepEqual(newLiveUnlocks(d, restored), []);
    d = restored;
  }
  assert.equal(total(d), total(fixture));
  assert.deepEqual(d.avatarChoices, choices);
  const replay = reconcileAvatars(JSON.parse(JSON.stringify(lower)));
  assert.deepEqual(newLiveUnlocks(lower, replay), []);
  assert.deepEqual(replay.avatarChoices, choices);
});
