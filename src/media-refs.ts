import type { Data } from "./model.ts";
export function cleanCovers(d: Data): Data {
  const ids = new Set([
    ...d.visits.flatMap((v) => v.photos),
    ...d.trash.flatMap((x) => x.visit.photos),
    ...d.drafts.flatMap((x) => x.visit?.photos ?? []),
    ...d.places.flatMap((p) => p.photos),
    ...d.quests.flatMap((q) => q.photos ?? []),
  ]);
  return {
    ...d,
    quests: d.quests.map((q) =>
      q.cover && !ids.has(q.cover) ? { ...q, cover: undefined } : q,
    ),
    places: d.places.map((p) =>
      p.cover && !ids.has(p.cover) ? { ...p, cover: undefined } : p,
    ),
  };
}
