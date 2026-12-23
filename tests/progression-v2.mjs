import test from "node:test";
import assert from "node:assert/strict";
import { GAME } from "../src/game-config.ts";
import {
  blank,
  migrate,
  ledger,
  total,
  visitXP,
  level,
  Place,
} from "../src/model.ts";
import { reconcileAvatars, selectAcquiredAvatar } from "../src/avatars.ts";
import { recordTransition, restoreVisit } from "../src/lifecycle.ts";
import { effectiveVisit } from "../src/experience-preview.ts";
import { newLiveUnlocks } from "../src/evolution-events.ts";
import { mergeQuests, undoMerge } from "../src/quest-merge.ts";
import { legacyGame } from "./game-fixtures.mjs";
test("Courbe définitive, niveau maximal et répétitions illimitées pour les cinq catégories", () => {
  assert.deepEqual(
    GAME.thresholds,
    Array.from({ length: 30 }, (_, i) => Math.round(10000 * (i / 29) ** 1.9)),
  );
  assert.equal(level(0), 1);
  assert.equal(level(10000), 30);
  assert.equal(level(1e8), 30);
  const v = legacyGame().visits[0];
  for (const ordinal of [4, 5, 6, 1000]) {
    assert.equal(visitXP({ ...v, photos: [], ordinal, rulesVersion: 2 }), 12);
    assert.equal(
      visitXP({ ...v, photos: [], ordinal, rulesVersion: 1 }),
      ordinal === 4 ? 12 : 0,
    );
  }
});
test("Migration : soldes, journal, ordinaux, corbeille et avatars inchangés, deux versions de brouillons", () => {
  const raw = legacyGame(),
    before = JSON.stringify(raw),
    d = migrate(raw);
  assert.equal(total(d), 258);
  assert.equal(d.rulesVersion, 2);
  assert.equal(d.schema, 7);
  assert.deepEqual(d.events, raw.events);
  assert.deepEqual(d.avatarChoices, raw.avatarChoices);
  assert.deepEqual(
    d.visits.map((v) => v.ordinal),
    raw.visits.map((v) => v.ordinal),
  );
  assert.equal(visitXP(d.visits[4]), 0);
  assert.equal(visitXP(d.trash[0].visit), 0);
  assert.equal(d.drafts[0].visit.rulesVersion, 1);
  assert.equal(d.drafts[1].visit.rulesVersion, 2);
  assert.equal(d.progressionMigration.oldLevel, 15);
  assert.equal(d.progressionMigration.newLevel, 5);
  assert.deepEqual(newLiveUnlocks(raw, d), []);
  assert.deepEqual(migrate(d), d);
  assert.equal(JSON.stringify(raw), before);
});
test("Ancienne réalisation à zéro : pas de bonus rétroactif ; nouvelle réalisation : 10 % et bonus idempotent", () => {
  let d = migrate(legacyGame());
  const q = d.quests[0],
    v = d.visits[4];
  d = recordTransition(
    d,
    {
      ...d,
      visits: d.visits.map((x) =>
        x.id === v.id ? { ...x, rating: 0, note: "Ajout" } : x,
      ),
    },
    10000,
  );
  assert.equal(total(d), 258);
  assert.equal(d.events.at(-1).delta, 0);
  const next = effectiveVisit(d, q, d.drafts[1].visit, 10001);
  assert.equal(next.ordinal, 9);
  assert.equal(visitXP(next), 12);
  d = recordTransition(
    d,
    { ...d, visits: [...d.visits, next], counters: { [q.id]: 9 } },
    10001,
  );
  const enriched = {
    ...d,
    visits: d.visits.map((x) => (x.id === next.id ? { ...x, rating: 0 } : x)),
  };
  d = recordTransition(d, enriched, 10002);
  assert.equal(total(d), 272);
  assert.equal(total(recordTransition(d, d, 10003)), 272);
  assert.equal(d.visits.find((x) => x.id === next.id).ordinal, 9);
});
function mapsState(xp = 1930) {
  const p = Place.parse({
    id: "maps-test",
    name: "Lieux Maps fictifs",
    source: "google-maps",
    kind: "address",
    discoveredAt: 100,
    geoXP: xp,
  });
  return {
    ...blank(),
    places: [p],
    geoEvents: [
      {
        id: "maps-event",
        place: p.id,
        at: 100,
        delta: xp,
        action: "discovery",
      },
    ],
  };
}
test("Import avant toute quête : deux paliers en attente, aucun avatar arbitraire, résolution dans l’ordre", () => {
  let d = reconcileAvatars(mapsState());
  assert.deepEqual(d.pendingEvolutions, [6, 11]);
  assert.equal(d.avatarChoices.length, 0);
  assert.deepEqual(migrate(d), d);
  const q = { ...legacyGame().quests[0], id: "me-culture", c: 1, d: 1 };
  const v = {
    ...legacyGame().visits[0],
    id: "culture-v",
    q: q.id,
    base: 20,
    ordinal: 1,
    rulesVersion: 2,
    photos: [],
    time: 200,
  };
  const next = recordTransition(
    d,
    { ...d, quests: [q], visits: [v], counters: { [q.id]: 1 } },
    200,
  );
  assert.deepEqual(next.pendingEvolutions, []);
  assert.deepEqual(
    next.avatarChoices.map((c) => c.level),
    [6, 11],
  );
  assert.ok(next.avatarChoices.every((c) => c.avatarId.endsWith("culture")));
  assert.equal(next.selectedAvatarId, "level-11-culture");
  assert.equal(newLiveUnlocks(d, next).length, 2);
});
test("Retrait avant résolution : aucun palier futur fictif ; aucun choix sur une réalisation sans influence", () => {
  let d = reconcileAvatars(mapsState());
  const q = legacyGame().quests[0],
    v = { ...legacyGame().visits[4], rulesVersion: 1 };
  d = recordTransition(d, { ...d, quests: [q], visits: [v] }, 150);
  assert.equal(d.avatarChoices.length, 0);
  assert.deepEqual(d.pendingEvolutions, [6, 11]);
  d = recordTransition(
    d,
    { ...d, places: d.places.map((p) => ({ ...p, deletedAt: 200 })) },
    200,
  );
  assert.deepEqual(d.pendingEvolutions, []);
  assert.equal(d.avatarChoices.length, 0);
});
test("Sélection obtenue compatible, rechargement, perte de compatibilité et nouveau déblocage automatique", () => {
  const q = legacyGame().quests[0],
    v = { ...legacyGame().visits[0], rulesVersion: 2, photos: [] };
  let d = recordTransition(
    blank(),
    { ...mapsState(1300), quests: [q], visits: [v] },
    200,
  );
  assert.equal(d.selectedAvatarId, "level-11-gastronomie");
  d = selectAcquiredAvatar(d, "level-06-gastronomie");
  assert.equal(migrate(d).selectedAvatarId, d.selectedAvatarId);
  assert.throws(() => selectAcquiredAvatar(d, "level-26-gastronomie"));
  const choices = d.avatarChoices;
  const low = recordTransition(
    d,
    { ...d, places: d.places.map((p) => ({ ...p, deletedAt: 300 })) },
    300,
  );
  assert.equal(low.selectedAvatarId, "level-06-gastronomie");
  assert.deepEqual(low.avatarChoices, choices);
  assert.equal(
    selectAcquiredAvatar(low, "level-06-gastronomie").selectedAvatarId,
    "level-06-gastronomie",
  );
  const grown = recordTransition(
    d,
    {
      ...d,
      places: [
        ...d.places,
        { ...d.places[0], id: "maps-next", geoXP: 4700, discoveredAt: 400 },
      ],
    },
    400,
  );
  assert.ok(grown.avatarChoices.length > choices.length);
  assert.equal(grown.selectedAvatarId, grown.avatarChoices.at(-1).avatarId);
});

test("Influence Maps : valeur configurée, plafond de chaque fenêtre et exclusion du carnet manuel", () => {
  const q = legacyGame().quests[0],
    v = { ...legacyGame().visits[0], photos: [], rulesVersion: 2, time: 200 };
  const huge = recordTransition(
    blank(),
    { ...mapsState(100000), quests: [q], visits: [v] },
    200,
  );
  assert.equal(huge.avatarChoices.length, 5);
  for (const choice of huge.avatarChoices) {
    assert.ok(choice.historical[2] <= choice.historical[0] * 0.1 + 1e-10);
    assert.ok(choice.recent[2] <= choice.recent[0] * 0.1 + 1e-10);
  }
  assert.equal(total(huge), 100120);
  const small = {
    ...mapsState(10),
    quests: [q],
    visits: [v],
    events: [
      {
        id: "v-event",
        visit: v.id,
        q: q.id,
        c: 0,
        at: 200,
        delta: 120,
        action: "realization",
        reason: "gain",
      },
    ],
  };
  const thresholds = Array.from({ length: 30 }, (_, i) => i * 26);
  const mapped = reconcileAvatars(small, "replay", thresholds);
  assert.ok(
    Math.abs(
      mapped.avatarChoices[0].historical[2] /
        mapped.avatarChoices[0].historical[0] -
        0.05,
    ) < 1e-10,
  );
  const manual = reconcileAvatars(
    { ...small, places: small.places.map(({ source, ...p }) => p) },
    "replay",
    thresholds,
  );
  assert.equal(manual.avatarChoices[0].historical[2], 0);
});

test("Fusion future : ordinaux et crédits des deux versions immuables, compteur non réutilisé", () => {
  const d = migrate(legacyGame()),
    q = d.quests[0];
  const other = { ...q, id: "me-other" },
    v = {
      ...d.visits[0],
      id: "other-v",
      q: other.id,
      ordinal: 3,
      rulesVersion: 2,
      photos: [],
    };
  const before = recordTransition(
    d,
    {
      ...d,
      quests: [...d.quests, other],
      visits: [...d.visits, v],
      counters: { ...d.counters, [other.id]: 5 },
    },
    500,
  );
  const merged = mergeQuests(before, q.id, other.id, 600);
  for (const visit of before.visits) {
    const after = merged.visits.find((v) => v.id === visit.id);
    assert.equal(after.ordinal, visit.ordinal);
    assert.equal(after.rulesVersion, visit.rulesVersion);
    assert.equal(visitXP(after), visitXP(visit));
  }
  assert.equal(merged.trash[0].visit.ordinal, before.trash[0].visit.ordinal);
  const fresh = effectiveVisit(merged, other, { ...v, id: "new-future" }, 700);
  assert.equal(fresh.ordinal, 14);
  assert.equal(fresh.rulesVersion, 2);
});

test("Récupération d’une fusion enregistrée dans un ancien ZIP : règles historiques conservées", () => {
  const raw = legacyGame();
  raw.quests.push({ ...raw.quests[0], id: "me-other" });
  const current = mergeQuests(migrate(raw), raw.quests[0].id, "me-other", 400);
  current.revision = current.merges[0].revision;
  current.merges[0].snapshot = JSON.stringify(raw);
  const restored = undoMerge(current, current.merges[0].id);
  assert.equal(restored.rulesVersion, 2);
  assert.equal(total(restored), 258);
  assert.equal(restored.visits[4].rulesVersion, 1);
  assert.equal(visitXP(restored.visits[4]), 0);
  assert.equal(restored.merges[0].undone, true);
});
