import { GAME, LEGACY_GAME } from "./game-config.ts";
import { costs, type Q } from "./model.ts";
import type { Data, V } from "./model";
export function oldXP(v: V[]) {
  if (!v.length) return 0;
  return Math.round(
    (v[0].base *
      (10 +
        3 * +v.some((x) => x.photos.length > 0) +
        2 * +v.some((x) => !!x.loc.trim()) +
        2 * +v.some((x) => x.rating !== null) +
        +v.some((x) => !!x.note.trim()))) /
      10,
  );
}
export const bonus = (v: V) =>
  GAME.bonus.photo * +(v.photos.length > 0) +
  GAME.bonus.location * +!!(v.loc.trim() || v.place) +
  GAME.bonus.rating * +(v.rating !== null) +
  GAME.bonus.note * +!!v.note.trim();
export const coefficient = (n: number, version = GAME.version as number) =>
  version === 1
    ? (LEGACY_GAME.repeat[n - 1] ?? 0)
    : (GAME.repeat[n - 1] ?? GAME.repeatTail);
export function visitXP(v: V, n = 1) {
  if (v.xpLock)
    return Math.max(
      0,
      v.xpLock.xp + Math.round(v.xpLock.scale * (bonus(v) - v.xpLock.bonus)),
    );
  if (v.legacyXP !== undefined)
    return Math.max(
      0,
      v.legacyXP +
        Math.round(
          v.base *
            coefficient(v.ordinal ?? n, v.rulesVersion) *
            (bonus(v) - (v.legacyBonus ?? 0)),
        ),
    );
  return Math.round(
    v.base * coefficient(v.ordinal ?? n, v.rulesVersion) * (1 + bonus(v)),
  );
}
export function xp(v: V[]) {
  return v.reduce((sum, w, i) => sum + visitXP(w, i + 1), 0);
}
export const total = (d: Data) =>
  d.quests.reduce((n, q) => n + xp(d.visits.filter((v) => v.q === q.id)), 0) +
  d.places.reduce(
    (n, p) =>
      n +
      (p.discoveredAt !== undefined && p.deletedAt === undefined
        ? (p.geoXP ?? 0)
        : 0),
    0,
  );
export const threshold = (n: number) =>
  GAME.thresholds[n - 1] ??
  Math.round(((n - 1) * GAME.thresholds.at(-1)!) / 29);
export const level = (x: number) =>
  Array.from({ length: 30 }, (_, i) => threshold(i + 1)).filter((n) => n <= x)
    .length;
export function due(d: Data, now = Date.now()) {
  return d.since > 0 && now - d.since >= 15 * 86400000;
}

// Date vécue = day. L'ordre des événements suit les validations et corrections.
function balances(d: Data) {
  const groups = new Map<string, V[]>();
  for (const v of d.visits) {
    const group = groups.get(v.q) ?? [];
    group.push(v);
    groups.set(v.q, group);
  }
  return new Map(
    d.quests.map((q) => [q.id + "|" + q.c, xp(groups.get(q.id) ?? [])]),
  );
}
export function ledger(d: Data, at?: number): Data {
  const left = balances(d);
  const events = d.events.slice();
  for (const e of events) {
    const key = e.q + "|" + e.c;
    left.set(key, (left.get(key) ?? 0) - e.delta);
  }
  if (!at && events.length && [...left.values()].some(Boolean))
    throw Error("Historique XP incohérent");
  if (!events.length && !at) {
    const groups = new Map<string, V[]>();
    const category = new Map(d.quests.map((q) => [q.id, q.c]));
    for (const v of [...d.visits].sort((a, b) => a.time - b.time)) {
      const group = groups.get(v.q) ?? [],
        before = xp(group);
      group.push(v);
      groups.set(v.q, group);
      const delta = xp(group) - before;
      if (delta)
        events.push({
          id: `xp-migration-${events.length}`,
          sequence: events.length + d.geoEvents.length,
          visit: v.id,
          q: v.q,
          c: category.get(v.q)!,
          at: v.time,
          delta,
          reason: "migration",
          action: "migration",
        });
    }
  } else if (at) {
    for (const [key, delta] of [...left].sort((a, b) => a[1] - b[1])) {
      if (!delta) continue;
      const [q, c] = key.split("|");
      events.push({
        id: `xp-${d.revision + 1}-${events.length}`,
        sequence: events.length + d.geoEvents.length,
        q,
        c: +c,
        at,
        delta,
        reason: delta < 0 ? "correction" : "gain",
      });
    }
  }
  const geo = new Map(
    d.places.map((p) => [
      p.id,
      p.discoveredAt !== undefined && p.deletedAt === undefined
        ? (p.geoXP ?? 0)
        : 0,
    ]),
  );
  for (const e of d.geoEvents)
    geo.set(e.place, (geo.get(e.place) ?? 0) - e.delta);
  if ([...geo.values()].some(Boolean))
    throw Error("Historique géographique incohérent");
  return { ...d, events };
}

export function validationBase(d: Data, q: Q) {
  return (
    d.bases[q.id] ??
    [...d.visits, ...d.trash.map((x) => x.visit)]
      .filter((v) => v.q === q.id)
      .sort((a, b) => a.time - b.time)[0]?.base ??
    costs[q.d]
  );
}
