import { reconcileAvatars } from "./avatars.ts";
import { visitXP, ledger, type Data, type V } from "./model.ts";
export function moveToTrash(prev: Data, next: Data, at: number): Data {
  const missing = prev.visits.filter(
    (v) => !next.visits.some((w) => w.id === v.id),
  );
  if (!missing.length) return next;
  const quests = [...next.quests];
  for (const v of missing) {
    if (!quests.some((q) => q.id === v.q)) {
      const q = prev.quests.find((q) => q.id === v.q)!;
      quests.push({ ...q, archived: true });
    }
  }
  return {
    ...next,
    quests,
    trash: [
      ...next.trash,
      ...missing
        .filter((v) => !next.trash.some((x) => x.visit.id === v.id))
        .map((visit) => ({ visit, deletedAt: at })),
    ],
  };
}
export function recordTransition(
  prev: Data,
  next: Data,
  at: number,
  avatarThresholds?: number[],
): Data {
  const events = [...prev.events];
  const merging = JSON.stringify(prev.merges) !== JSON.stringify(next.merges);
  const emit = (
    v: V,
    c: number,
    delta: number,
    action: NonNullable<Data["events"][number]["action"]>,
  ) =>
    events.push({
      id: `xp-${prev.revision + 1}-${events.length}`,
      sequence: prev.geoEvents.length + events.length,
      q: v.q,
      visit: v.id,
      c,
      at,
      delta,
      action,
      reason: delta < 0 ? "correction" : "gain",
    });
  for (const v of prev.visits) {
    const w = next.visits.find((w) => w.id === v.id),
      c = prev.quests.find((q) => q.id === v.q)!.c;
    if (!w) {
      emit(v, c, -visitXP(v), "deletion");
      continue;
    }
    const nc = next.quests.find((q) => q.id === w.q)!.c;
    if (v.q !== w.q) {
      emit(v, c, -visitXP(v), "merge");
      emit(w, nc, visitXP(w), "merge");
    } else if (c !== nc) {
      emit(v, c, -visitXP(v), "category");
      emit(w, nc, visitXP(w), "category");
    } else if (JSON.stringify(v) !== JSON.stringify(w))
      emit(
        w,
        c,
        visitXP(w) - visitXP(v),
        merging
          ? "merge"
          : [w.photos.join(), w.loc, w.place, w.rating, w.note].join("|") !==
              [v.photos.join(), v.loc, v.place, v.rating, v.note].join("|")
            ? "bonus"
            : "correction",
      );
  }
  for (const v of next.visits)
    if (!prev.visits.some((w) => w.id === v.id))
      emit(
        v,
        next.quests.find((q) => q.id === v.q)!.c,
        visitXP(v),
        prev.trash.some((x) => x.visit.id === v.id)
          ? "restoration"
          : "realization",
      );
  const converted = new Set(
    next.places
      .filter(
        (p) =>
          p.source === "google-maps" &&
          prev.places.some(
            (old) => old.id === p.id && old.source !== "google-maps",
          ),
      )
      .map((p) => p.id),
  );
  const geoEvents = prev.geoEvents.map((e) =>
    converted.has(e.place) && !e.source
      ? { ...e, source: "manual" as const }
      : e,
  );
  for (const p of next.places) {
    const before = prev.places.find((x) => x.id === p.id);
    if (
      converted.has(p.id) &&
      before?.discoveredAt !== undefined &&
      before.deletedAt === undefined
    ) {
      for (const [delta, source, action] of [
        [-(before.geoXP ?? 0), "manual", "correction"],
        [
          p.deletedAt === undefined ? (p.geoXP ?? 0) : 0,
          "google-maps",
          "discovery",
        ],
      ] as const) {
        if (delta)
          geoEvents.push({
            id: `geo-${prev.revision + 1}-${geoEvents.length}`,
            sequence: events.length + geoEvents.length,
            place: p.id,
            at,
            delta,
            source,
            action,
          });
      }
      continue;
    }
    const delta =
      (p.discoveredAt !== undefined && p.deletedAt === undefined
        ? (p.geoXP ?? 0)
        : 0) -
      (before?.discoveredAt !== undefined && before.deletedAt === undefined
        ? (before.geoXP ?? 0)
        : 0);
    if (
      delta ||
      (before?.discoveredAt === undefined && p.discoveredAt !== undefined)
    )
      geoEvents.push({
        id: `geo-${prev.revision + 1}-${geoEvents.length}`,
        sequence: events.length + geoEvents.length,
        place: p.id,
        source: p.source === "google-maps" ? "google-maps" : "manual",
        at,
        delta,
        action:
          before?.deletedAt !== undefined && p.deletedAt === undefined
            ? "restoration"
            : before?.discoveredAt === undefined && p.discoveredAt !== undefined
              ? "discovery"
              : "correction",
      });
  }
  return reconcileAvatars(
    ledger({ ...next, events, geoEvents }),
    "live",
    avatarThresholds,
  );
}
export function restoreVisit(d: Data, id: string): Data {
  const item = d.trash.find((x) => x.visit.id === id);
  if (!item) throw Error("Souvenir introuvable");
  return {
    ...d,
    trash: d.trash.filter((x) => x.visit.id !== id),
    visits: [...d.visits, item.visit],
    quests: d.quests.map((q) =>
      q.id === item.visit.q && q.deletedAt !== undefined
        ? {
            ...q,
            deletedAt: undefined,
            deletedVisits: undefined,
            archived: !!q.mergedInto,
          }
        : q,
    ),
  };
}
export function trashQuest(d: Data, id: string, at = Date.now()): Data {
  const q = d.quests.find((q) => q.id === id);
  if (!q || !q.mine) throw Error("Quête personnelle introuvable");
  return moveToTrash(
    d,
    {
      ...d,
      quests: d.quests.map((q) =>
        q.id === id
          ? {
              ...q,
              deletedAt: at,
              archived: true,
              deletedVisits: d.visits
                .filter((v) => v.q === id)
                .map((v) => v.id),
            }
          : q,
      ),
      visits: d.visits.filter((v) => v.q !== id),
      stars: d.stars.filter((q) => q !== id),
    },
    at,
  );
}
export function restoreQuest(d: Data, id: string): Data {
  const q = d.quests.find((q) => q.id === id);
  if (!q) throw Error("Quête introuvable");
  const restore = new Set(q.deletedVisits ?? []);
  return {
    ...d,
    quests: d.quests.map((q) =>
      q.id === id
        ? {
            ...q,
            deletedAt: undefined,
            deletedVisits: undefined,
            archived: false,
          }
        : q,
    ),
    visits: [
      ...d.visits,
      ...d.trash.filter((x) => restore.has(x.visit.id)).map((x) => x.visit),
    ],
    trash: d.trash.filter((x) => !restore.has(x.visit.id)),
  };
}
