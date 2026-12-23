import { AvatarChoice } from "./avatar-config.ts";
import { reconcileAvatars } from "./avatars.ts";
import { GAME, LEGACY_GAME } from "./game-config.ts";
import { oldXP, bonus, xp, ledger, total, visitXP, coefficient } from "./xp.ts";
export * from "./xp.ts";
import { z } from "zod";
import { MapsState, emptyMaps } from "./maps-model.ts";
export const cats = [
  "Gastronomie",
  "Culture",
  "Aventure",
  "Snack",
  "Vie locale",
];
export const costs = GAME.costs;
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
  addedAt: z.int().nonnegative().optional(),
  archived: z.boolean().optional(),
  deletedAt: z.number().nonnegative().optional(),
  deletedVisits: z.array(id).optional(),
  purged: z.boolean().optional(),
  customized: z.boolean().optional(),
  photos: z.array(id).optional(),
  tags: z.array(z.string()).optional(),
  cover: id.optional(),
  place: id.optional(),
  mergedInto: id.optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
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
  rulesVersion: z.union([z.literal(1), z.literal(2)]).optional(),
  tags: z.array(z.string()).optional(),
  friend: z.string().optional(),
  place: id.optional(),
  originQuest: id.optional(),
  xpLock: z
    .object({
      xp: z.number().nonnegative(),
      bonus: z.number(),
      scale: z.number().nonnegative(),
    })
    .optional(),
  legacyXP: z.number().optional(),
  legacyBonus: z.number().optional(),
  base: z.number().refine((n) => costs.includes(n)),
});
export type V = z.infer<typeof Visit>;
export const Place = z.object({
  source: z.literal("google-maps").optional(),
  id,
  name: z.string().trim().min(1),
  kind: z.enum(["address", "district", "city"]),
  country: z.string().default("Corée du Sud"),
  city: z.string().default(""),
  district: z.string().default(""),
  cityId: id.optional(),
  districtId: id.optional(),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  google: z.string().default(""),
  rating: z.int().min(0).max(20).nullable().default(null),
  note: z.string().default(""),
  photos: z.array(id).default([]),
  cover: id.optional(),
  tags: z.array(z.string()).default([]),
  friend: z.string().default(""),
  favorite: z.boolean().default(false),
  day: z.iso.date().optional(),
  discoveredAt: z.int().nonnegative().optional(),
  geoXP: z.int().nonnegative().optional(),
  deletedAt: z.number().nonnegative().optional(),
  purged: z.boolean().optional(),
});
export type P = z.infer<typeof Place>;
export const Catalog = z
  .object({ version: z.int().positive(), items: z.array(Quest).nonempty() })
  .refine(
    (c) =>
      new Set(c.items.map((q) => q.id)).size === c.items.length &&
      c.items.every(
        (q) =>
          q.id.startsWith("kr-") &&
          !q.mine &&
          !q.photos &&
          !q.cover &&
          !q.place &&
          !q.mergedInto &&
          q.deletedAt === undefined &&
          !q.purged &&
          !q.deletedVisits &&
          !q.customized,
      ),
  );
export const State = z
  .object({
    format: z.literal(1),
    schema: z
      .union([z.literal(4), z.literal(5), z.literal(6), z.literal(7)])
      .default(5)
      .transform(() => 7 as const),
    maps: MapsState.default(emptyMaps),
    rulesVersion: z.union([z.literal(1), z.literal(2)]).default(1),
    selectedAvatarId: id.optional(),
    pendingEvolutions: z
      .array(
        z.union([
          z.literal(6),
          z.literal(11),
          z.literal(16),
          z.literal(21),
          z.literal(26),
        ]),
      )
      .default([]),
    progressionMigration: z
      .object({
        from: z.literal(1),
        to: z.literal(2),
        oldLevel: z.int().min(1).max(30),
        newLevel: z.int().min(1).max(30),
        xp: z.number().nonnegative(),
        avatarIds: z.array(z.string()),
        pendingLevels: z.array(z.number().int()),
        acknowledged: z.boolean(),
      })
      .optional(),
    avatarChoices: z.array(AvatarChoice).default([]),
    places: z.array(Place).default([]),
    geoEvents: z
      .array(
        z.object({
          id,
          place: id,
          source: z.enum(["manual", "google-maps"]).optional(),
          sequence: z.int().nonnegative().optional(),
          at: z.number(),
          delta: z.int(),
          action: z.enum([
            "discovery",
            "correction",
            "migration",
            "restoration",
          ]),
        }),
      )
      .default([]),
    merges: z
      .array(
        z.object({
          id,
          source: id,
          target: id,
          at: z.number(),
          revision: z.int(),
          snapshot: z.string(),
          undone: z.boolean().optional(),
        }),
      )
      .default([]),
    exports: z
      .array(
        z.object({
          id,
          at: z.number(),
          size: z.number(),
          type: z.enum(["complete", "parts", "readable"]),
          parts: z.int(),
          visits: z.int(),
          photos: z.int(),
        }),
      )
      .default([]),
    evolution: z.literal(2).optional(),
    trash: z
      .array(z.object({ visit: Visit, deletedAt: z.number() }))
      .default([]),
    bases: z
      .record(
        z.string(),
        z.number().refine((n) => costs.includes(n)),
      )
      .default({}),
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
          id: id.optional(),
          visit: id.optional(),
          sequence: z.int().nonnegative().optional(),
          action: z
            .enum([
              "realization",
              "bonus",
              "deletion",
              "restoration",
              "category",
              "migration",
              "correction",
              "merge",
            ])
            .optional(),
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
    hearts: z.array(id).default([]),
    hidden: z.array(id),
    changed: z.number(),
    backup: z.number(),
    since: z.number(),
  })
  .refine((d) => {
    const ids = new Set(d.quests.map((q) => q.id)),
      all = [...d.visits, ...d.trash.map((x) => x.visit)],
      pics = all.flatMap((v) => v.photos);
    const places = new Map(d.places.map((p) => [p.id, p]));
    return (
      places.size === d.places.length &&
      new Set(d.maps.lists.map((l) => l.id)).size === d.maps.lists.length &&
      new Set(d.maps.records.map((r) => r.place)).size ===
        d.maps.records.length &&
      d.maps.records.every(
        (r) =>
          places.get(r.place)?.source === "google-maps" &&
          r.lists.every((id) => d.maps.lists.some((l) => l.id === id)),
      ) &&
      new Set(d.avatarChoices.map((c) => c.level)).size ===
        d.avatarChoices.length &&
      new Set(d.events.flatMap((e) => (e.id ? [e.id] : []))).size ===
        d.events.filter((e) => e.id).length &&
      new Set(d.geoEvents.map((e) => e.id)).size === d.geoEvents.length &&
      d.quests.every((q) => {
        const seen = new Set<string>();
        let current: Q | undefined = q;
        while (current?.mergedInto) {
          if (seen.has(current.id)) return false;
          seen.add(current.id);
          current = d.quests.find((x) => x.id === current!.mergedInto);
        }
        return true;
      }) &&
      d.places.every(
        (p) =>
          (p.lat === null) === (p.lng === null) &&
          (!p.cityId ||
            (p.kind !== "city" &&
              p.id !== p.cityId &&
              places.get(p.cityId)?.kind === "city")) &&
          (!p.districtId ||
            (p.kind === "address" &&
              places.get(p.districtId)?.kind === "district")) &&
          (!p.cityId ||
            !p.districtId ||
            !places.get(p.districtId)?.cityId ||
            places.get(p.districtId)?.cityId === p.cityId),
      ) &&
      d.drafts.every(
        (x) =>
          !x.visit ||
          (x.visit.q === x.quest.id &&
            (!x.visit.place || places.has(x.visit.place))),
      ) &&
      all.every((v) => !v.place || places.has(v.place)) &&
      d.quests.every(
        (q) =>
          (!q.place || places.has(q.place)) &&
          (!q.mergedInto || (q.mergedInto !== q.id && ids.has(q.mergedInto))),
      ) &&
      d.geoEvents.every((e) => places.has(e.place)) &&
      d.stars.every((k) => ids.has(k)) &&
      d.hearts.every((k) => ids.has(k)) &&
      d.hidden.every((k) => ids.has(k) && k.startsWith("kr-")) &&
      ids.size === d.quests.length &&
      d.quests.every((q) =>
        q.mine ? q.id.startsWith("me-") : q.id.startsWith("kr-"),
      ) &&
      new Set(all.map((v) => v.id)).size === all.length &&
      new Set(pics).size === pics.length &&
      all.every((v) => ids.has(v.q))
    );
  });
export type Data = z.infer<typeof State>;
export function blank(): Data {
  return {
    format: 1,
    schema: 7,
    maps: emptyMaps(),
    rulesVersion: 2,
    pendingEvolutions: [],
    avatarChoices: [],
    places: [],
    geoEvents: [],
    merges: [],
    exports: [],
    evolution: 2,
    trash: [],
    bases: {},
    counters: {},
    drafts: [],
    tiers: [],
    revision: 0,
    events: [],
    version: 0,
    quests: [],
    stars: [],
    hearts: [],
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
  const seen = new Set(
    [...d.visits, ...d.trash.map((x) => x.visit)].map((v) => v.q),
  );
  const items = c.items.map((q) => ({
    ...q,
    c: seen.has(q.id) ? (historical.get(q.id) ?? q.c) : q.c,
    archived: !!d.quests.find((x) => x.id === q.id)?.mergedInto,
    ...Object.fromEntries(
      [
        "tags",
        "photos",
        "cover",
        "place",
        "mergedInto",
        "lat",
        "lng",
        "friend",
        "customized",
        "addedAt",
        "deletedAt",
        "deletedVisits",
        "purged",
        ...(d.quests.find((x) => x.id === q.id)?.customized
          ? ["hint", "city", "country", "link", "d"]
          : []),
      ]
        .filter(
          (k) =>
            d.quests.find((x) => x.id === q.id)?.[k as keyof Q] !== undefined,
        )
        .map((k) => [k, d.quests.find((x) => x.id === q.id)![k as keyof Q]]),
    ),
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
function migrateState(raw: unknown): Data {
  const parsed = State.parse(raw);
  const d = {
    ...parsed,
    hearts: [
      ...new Set([
        ...parsed.hearts,
        ...parsed.stars.filter(
          (id) =>
            parsed.counters[id] > 0 ||
            parsed.visits.some((v) => v.q === id) ||
            parsed.trash.some((x) => x.visit.q === id),
        ),
      ]),
    ],
  };
  const bases = {
    ...Object.fromEntries(
      d.quests.flatMap((q) => {
        const first = [...d.visits, ...d.trash.map((x) => x.visit)]
          .filter((v) => v.q === q.id)
          .sort((a, b) => a.time - b.time)[0];
        return first ? [[q.id, first.base]] : [];
      }),
    ),
    ...d.bases,
  };
  if (d.evolution === 2)
    return {
      ...d,
      bases,
      stars: d.stars.filter(
        (id) =>
          !(d.counters[id] > 0) &&
          !d.visits.some((v) => v.q === id) &&
          !d.trash.some((x) => x.visit.q === id),
      ),
    };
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
    bases,
    visits,
    counters,
    stars: d.stars.filter((id) => !visits.some((v) => v.q === id)),
  };
}
export function migrate(raw: unknown): Data {
  let d = migrateState(raw);
  if (d.rulesVersion === 2) return reconcileAvatars(ledger(d));
  // Stamp before ledger/replay so the new repeat tail cannot credit old visits.
  const counters = { ...d.counters };
  for (const v of [...d.visits, ...d.trash.map((x) => x.visit)])
    counters[v.q] = Math.max(counters[v.q] ?? 0, v.ordinal ?? 0);
  const positions = new Map<string, number>();
  const stamp = (v: V, n = 1): V => {
    const old = { ...v, rulesVersion: v.rulesVersion ?? 1 } as V;
    if (v.ordinal !== undefined) return old;
    const ordinal = (counters[v.q] ?? 0) + 1;
    counters[v.q] = ordinal;
    return {
      ...old,
      ordinal,
      xpLock: v.xpLock ?? {
        xp: visitXP(old, n),
        bonus: bonus(v),
        scale: v.base * coefficient(n, old.rulesVersion),
      },
    };
  };
  d = {
    ...d,
    counters,
    visits: d.visits.map((v) => {
      const n = (positions.get(v.q) ?? 0) + 1;
      positions.set(v.q, n);
      return stamp(v, n);
    }),
    trash: d.trash.map((x) => ({ ...x, visit: stamp(x.visit) })),
  };
  d = reconcileAvatars(
    ledger(d),
    "replay",
    LEGACY_GAME.thresholds,
    GAME.influence.method,
    { geography: 0, geographyCap: 0, deferEmpty: false },
  );
  const score = total(d),
    avatarIds = d.avatarChoices.map((c) => c.avatarId);
  // New drafts use new rules; edits to existing visits retain their old version.
  const historical = new Map(
    [...d.visits, ...d.trash.map((x) => x.visit)].map((v) => [v.id, v]),
  );
  d = reconcileAvatars({
    ...d,
    rulesVersion: 2,
    drafts: d.drafts.map((x) => ({
      ...x,
      visit: x.visit
        ? {
            ...x.visit,
            rulesVersion: historical.get(x.visit.id)?.rulesVersion ?? 2,
          }
        : null,
    })),
  });
  return {
    ...d,
    progressionMigration: {
      from: 1,
      to: 2,
      oldLevel: Math.max(
        1,
        LEGACY_GAME.thresholds.filter((n) => n <= score).length,
      ),
      newLevel: Math.max(1, GAME.thresholds.filter((n) => n <= score).length),
      xp: score,
      avatarIds,
      pendingLevels: d.pendingEvolutions,
      acknowledged: false,
    },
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

export function publicCatalogQuest(q: Q): Q {
  const {
    photos,
    cover,
    place,
    mergedInto,
    tags,
    friend,
    customized,
    deletedAt,
    deletedVisits,
    purged,
    ...publicFields
  } = q;
  return {
    ...publicFields,
    ...(customized
      ? { hint: "", city: "", country: "", link: "", lat: null, lng: null }
      : {}),
    friend: "",
  };
}
export function restoreCatalog(data: Data, current: Data): Data {
  const originals = new Map(data.quests.map((q) => [q.id, q]));
  const merged = merge(
    { ...data, version: 0 },
    {
      version: current.version,
      items: current.quests
        .filter((q) => !q.mine && !q.archived)
        .map(publicCatalogQuest),
    },
  );
  const keys = [
    "photos",
    "cover",
    "tags",
    "friend",
    "place",
    "mergedInto",
    "customized",
    "deletedAt",
    "deletedVisits",
    "purged",
    "hint",
    "city",
    "country",
    "link",
    "lat",
    "lng",
  ] as const;
  return {
    ...merged,
    quests: merged.quests.map((q) => {
      const before = originals.get(q.id);
      return before
        ? {
            ...q,
            ...Object.fromEntries(
              keys
                .filter((k) => before[k] !== undefined)
                .map((k) => [k, before[k]]),
            ),
          }
        : q;
    }),
  };
}
