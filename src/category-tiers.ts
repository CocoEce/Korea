import { cats, type Data } from "./model.ts";
export const defaultTierId = (c: number) => "default-category-" + c;
export const isDefaultTier = (id: string) =>
  cats.some((_, c) => defaultTierId(c) === id);
export function categoryTiers(d: Data): Data["tiers"] {
  return cats.map((title, c) => {
    const saved = d.tiers.find((t) => t.id === defaultTierId(c));
    const items =
      saved?.items.filter((x) =>
        d.quests.some((q) => q.id === x.q && q.c === c),
      ) ?? [];
    const completed = d.quests.filter(
      (q) => q.c === c && d.visits.some((v) => v.q === q.id),
    );
    return {
      id: defaultTierId(c),
      title,
      c,
      items: [
        ...items,
        ...completed
          .filter((q) => !items.some((x) => x.q === q.id))
          .map((q) => ({ q: q.id, rank: "Non classé" as const })),
      ],
    };
  });
}
