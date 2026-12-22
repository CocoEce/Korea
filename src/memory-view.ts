import { cats, type Data, type Q, type V } from "./model.ts";
import { fold } from "./search.ts";
export type MemorySort = "date" | "rating" | "category";
export type MemoryFilters = {
  category: number;
  query: string;
  city: string;
  date: string;
  tag: string;
  hearts: boolean;
};
export const initialMemoryFilters: MemoryFilters = {
  category: -1,
  query: "",
  city: "",
  date: "",
  tag: "",
  hearts: false,
};
export function filterMemories(d: Data, f: MemoryFilters): V[] {
  const quests = new Map(d.quests.map((q) => [q.id, q]));
  return d.visits.filter((v) => {
    const q = quests.get(v.q);
    if (!q) return false;
    return (
      (f.category < 0 || q.c === f.category) &&
      (!f.hearts || d.hearts.includes(q.id)) &&
      (!f.date || v.day === f.date) &&
      (!f.city || fold([q.city, v.loc].join(" ")).includes(fold(f.city))) &&
      (!f.tag || [...(q.tags ?? []), ...(v.tags ?? [])].includes(f.tag)) &&
      fold(
        [
          q.name,
          q.city,
          q.country,
          v.loc,
          v.note,
          v.friend,
          q.friend,
          ...(q.tags ?? []),
          ...(v.tags ?? []),
        ].join(" "),
      ).includes(fold(f.query))
    );
  });
}
export const meanRating = (visits: V[]) => {
  const rated = visits.filter((v) => v.rating !== null);
  return rated.length
    ? rated.reduce((n, v) => n + v.rating!, 0) / rated.length
    : null;
};
export const byRecent = (a: V, b: V) =>
  b.day.localeCompare(a.day) || b.time - a.time || a.id.localeCompare(b.id);
export function sortMemories(d: Data, visits: V[], sort: MemorySort) {
  const quests = new Map(d.quests.map((q) => [q.id, q]));
  return visits
    .slice()
    .sort((a, b) =>
      sort === "rating"
        ? (b.rating ?? -1) - (a.rating ?? -1) || byRecent(a, b)
        : sort === "category"
          ? (quests.get(a.q)?.c ?? 0) - (quests.get(b.q)?.c ?? 0) ||
            byRecent(a, b)
          : byRecent(a, b),
    );
}
export type MemoryGroup = { q: Q; visits: V[]; average: number | null };
export function memoryGroups(d: Data, visits: V[]): MemoryGroup[] {
  const groups = new Map<string, V[]>();
  for (const v of visits) groups.set(v.q, [...(groups.get(v.q) ?? []), v]);
  return [...groups].flatMap(([id, visits]) => {
    const q = d.quests.find((q) => q.id === id);
    return q
      ? [
          {
            q,
            visits: visits.slice().sort(byRecent),
            average: meanRating(visits),
          },
        ]
      : [];
  });
}
export function rankedMemories(d: Data, visits: V[]) {
  return memoryGroups(d, visits)
    .filter((g) => g.average !== null)
    .sort(
      (a, b) =>
        b.average! - a.average! ||
        byRecent(a.visits[0], b.visits[0]) ||
        a.q.name.localeCompare(b.q.name, "fr"),
    );
}
export function memorySections(d: Data, visits: V[], sort: MemorySort) {
  if (sort === "rating")
    return [
      {
        key: "rating",
        label: "Par note moyenne",
        groups: rankedMemories(d, visits).concat(
          memoryGroups(d, visits)
            .filter((g) => g.average === null)
            .sort((a, b) => byRecent(a.visits[0], b.visits[0])),
        ),
      },
    ];
  const quests = new Map(d.quests.map((q) => [q.id, q]));
  const sections = new Map<string, V[]>();
  for (const v of sortMemories(d, visits, sort)) {
    const key =
      sort === "date" ? v.day.slice(0, 7) : String(quests.get(v.q)!.c);
    sections.set(key, [...(sections.get(key) ?? []), v]);
  }
  return [...sections].map(([key, rows]) => ({
    key,
    label:
      sort === "category"
        ? cats[Number(key)]
        : new Date(
            Number(key.slice(0, 4)),
            Number(key.slice(5, 7)) - 1,
            1,
            12,
          ).toLocaleDateString("fr", { month: "long", year: "numeric" }),
    groups: memoryGroups(d, rows).sort((a, b) =>
      byRecent(a.visits[0], b.visits[0]),
    ),
  }));
}
export function mergeTierProjection(
  original: Data["tiers"][number]["items"],
  next: Data["tiers"][number]["items"],
  visibleIds: ReadonlySet<string>,
) {
  const remaining = next.slice(),
    result: typeof original = [];
  for (const item of original) {
    if (!visibleIds.has(item.q)) result.push(item);
    else {
      const replacement = remaining.shift();
      if (replacement) result.push(replacement);
    }
  }
  return [...result, ...remaining];
}
