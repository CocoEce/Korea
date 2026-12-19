import { z } from "zod";
export const cats = [
  "Gastronomie",
  "Culture",
  "Aventure",
  "Snack",
  "Vie locale",
];
export const costs = [10, 20, 40, 80, 120];
const id = z
  .string()
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const Quest = z.object({
  id,
  name: z.string().trim().min(1),
  c: z.int().min(0).max(4),
  d: z.int().min(0).max(4),
  hint: z.string().default(""),
  city: z.string().default(""),
  country: z.string().default(""),
  friend: z.string().default(""),
  link: z.string().default(""),
  ko: z.string().optional(),
  price: z.string().optional(),
  mine: z.boolean().optional(),
  archived: z.boolean().optional(),
});
export type Q = z.infer<typeof Quest>;
const Visit = z.object({
  id,
  q: id,
  day: z.iso.date(),
  loc: z.string(),
  rating: z.int().min(0).max(20).nullable(),
  note: z.string(),
  photos: z.array(id),
  time: z.int().nonnegative(),
  ordinal: z.int().positive().optional(),
  legacyXP: z.number().optional(),
  legacyBonus: z.number().optional(),
  base: z.number().refine((n) => costs.includes(n)),
});
export type V = z.infer<typeof Visit>;
export const Catalog = z
  .object({ version: z.int().positive(), items: z.array(Quest).nonempty() })
  .refine(
    (c) =>
      new Set(c.items.map((q) => q.id)).size === c.items.length &&
      c.items.every((q) => q.id.startsWith("kr-") && !q.mine),
  );
export const State = z
  .object({
    format: z.literal(1),
    evolution: z.literal(2).optional(),
    counters: z.record(z.string(), z.number()).default({}),
    drafts: z
      .array(
        z.object({
          id,
          quest: Quest.extend({ name: z.string() }),
          visit: Visit.nullable(),
        }),
      )
      .default([]),
    tiers: z
      .array(
        z.object({
          id,
          title: z.string().min(1),
          c: z.int().min(0).max(4),
          items: z.array(
            z.object({
              q: id,
              rank: z.enum(["S", "A", "B", "C", "D", "Non classé"]),
            }),
          ),
        }),
      )
      .default([]),
    revision: z.int().nonnegative().default(0),
    events: z
      .array(
        z.object({
          q: id,
          c: z.int().min(0).max(4),
          at: z.int().nonnegative(),
          delta: z.int(),
          reason: z.enum(["migration", "gain", "correction"]),
        }),
      )
      .default([]),
    version: z.int().nonnegative(),
    quests: z.array(Quest),
    visits: z.array(Visit),
    stars: z.array(id),
    hidden: z.array(id),
    changed: z.number(),
    backup: z.number(),
    since: z.number(),
  })
  .refine((d) => {
    const ids = new Set(d.quests.map((q) => q.id)),
      pics = d.visits.flatMap((v) => v.photos);
    return (
      d.stars.every((k) => ids.has(k)) &&
      d.hidden.every((k) => ids.has(k) && k.startsWith("kr-")) &&
      ids.size === d.quests.length &&
      d.quests.every((q) =>
        q.mine ? q.id.startsWith("me-") : q.id.startsWith("kr-"),
      ) &&
      new Set(d.visits.map((v) => v.id)).size === d.visits.length &&
      new Set(pics).size === pics.length &&
      d.visits.every((v) => ids.has(v.q))
    );
  });
export type Data = z.infer<typeof State>;
export function blank(): Data {
  return {
    format: 1,
    evolution: 2,
    counters: {},
    drafts: [],
    tiers: [],
    revision: 0,
    events: [],
    version: 0,
    quests: [],
    stars: [],
    hidden: [],
    visits: [],
    changed: 0,
    since: 0,
    backup: 0,
  };
}
export function merge(d: Data, c: z.infer<typeof Catalog>): Data {
  if (c.version <= d.version) return d;
  const historical = new Map(d.quests.map((q) => [q.id, q.c]));
  const seen = new Set(d.visits.map((v) => v.q));
  const items = c.items.map((q) => ({
    ...q,
    c: seen.has(q.id) ? (historical.get(q.id) ?? q.c) : q.c,
    archived: false,
  }));
  return {
    ...d,
    version: c.version,
    quests: [
      ...items,
      ...d.quests
        .filter((q) => q.mine || !items.some((i) => i.id === q.id))
        .map((q) => (q.mine ? q : { ...q, archived: true })),
    ],
  };
}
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
  0.3 * +(v.photos.length > 0) +
  0.2 * +!!v.loc.trim() +
  0.2 * +(v.rating !== null) +
  0.1 * +!!v.note.trim();
export const coefficient = (n: number) => [1, 0.5, 0.25, 0.1][n - 1] ?? 0;
export function visitXP(v: V, n = 1) {
  if (v.legacyXP !== undefined)
    return Math.max(
      0,
      v.legacyXP +
        Math.round(
          v.base *
            coefficient(v.ordinal ?? n) *
            (bonus(v) - (v.legacyBonus ?? 0)),
        ),
    );
  return Math.round(v.base * coefficient(v.ordinal ?? n) * (1 + bonus(v)));
}
export function xp(v: V[]) {
  return v.reduce((sum, w, i) => sum + visitXP(w, i + 1), 0);
}
export function migrate(raw: unknown): Data {
  const d = State.parse(raw);
  if (d.evolution === 2) return d;
  const visits: V[] = [],
    counters: Record<string, number> = {};
  for (const q of d.quests) {
    const group = d.visits
      .filter((v) => v.q === q.id)
      .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    const previous: V[] = [];
    for (const v of group) {
      const earned = oldXP([...previous, v]) - oldXP(previous);
      previous.push(v);
      visits.push({
        ...v,
        ordinal: previous.length,
        legacyXP: earned,
        legacyBonus: bonus(v),
      });
    }
    counters[q.id] = group.length;
  }
  return {
    ...d,
    evolution: 2,
    visits,
    counters,
    stars: d.stars.filter((id) => !visits.some((v) => v.q === id)),
  };
}
export function top(d: Data, c = -1) {
  return d.quests
    .filter((q) => c < 0 || q.c === c)
    .map((q) => {
      const visits = d.visits.filter((v) => v.q === q.id),
        rated = visits.filter((v) => v.rating !== null);
      return {
        q,
        visits,
        count: rated.length,
        average: rated.reduce((n, v) => n + v.rating!, 0) / rated.length,
      };
    })
    .filter((x) => x.count)
    .sort((a, b) => b.average - a.average);
}
export const total = (d: Data) =>
  d.quests.reduce((n, q) => n + xp(d.visits.filter((v) => v.q === q.id)), 0);
export const threshold = (n: number) => Math.round(((n - 1) * 528) / 29);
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
          q: v.q,
          c: category.get(v.q)!,
          at: v.time,
          delta,
          reason: "migration",
        });
    }
  } else if (at) {
    for (const [key, delta] of [...left].sort((a, b) => a[1] - b[1])) {
      if (!delta) continue;
      const [q, c] = key.split("|");
      events.push({
        q,
        c: +c,
        at,
        delta,
        reason: delta < 0 ? "correction" : "gain",
      });
    }
  }
  return { ...d, events };
}
