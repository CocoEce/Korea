import type { Data } from "./model.ts";
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase()
    .replace(/\s+/g, " ")
    .trim();
export const normalizeTags = (tags: string[]) => [
  ...new Set(tags.map((t) => fold(t).slice(0, 60)).filter(Boolean)),
];
export function allTags(d: Data) {
  return normalizeTags([
    ...d.quests.flatMap((q) => q.tags ?? []),
    ...d.visits.flatMap((v) => v.tags ?? []),
    ...d.places.flatMap((p) => p.tags),
    ...d.drafts.flatMap((x) => [
      ...(x.quest.tags ?? []),
      ...(x.visit?.tags ?? []),
    ]),
  ]).sort();
}
export function similar<
  T extends {
    id: string;
    name: string;
    c?: number;
    city?: string;
    lat?: number | null;
    lng?: number | null;
  },
>(candidate: T, items: T[]) {
  const name = fold(candidate.name);
  if (name.length < 3) return [];
  const words = new Set(name.split(" "));
  return items
    .filter((x) => x.id !== candidate.id)
    .map((item) => {
      const other = fold(item.name),
        tokens = other.split(" "),
        common = tokens.filter((t) => words.has(t)).length;
      let score =
        name === other
          ? 1
          : Math.max(
              name.includes(other) || other.includes(name) ? 0.8 : 0,
              common / Math.max(words.size, tokens.length),
            );
      if (candidate.city && fold(candidate.city) !== fold(item.city ?? ""))
        score *= 0.7;
      if (
        candidate.c !== undefined &&
        item.c !== undefined &&
        candidate.c !== item.c
      )
        score *= 0.8;
      if (
        candidate.lat != null &&
        candidate.lng != null &&
        item.lat != null &&
        item.lng != null &&
        Math.hypot(candidate.lat - item.lat, candidate.lng - item.lng) < 0.001
      )
        score = Math.max(score, 0.9);
      return { item, score };
    })
    .filter((x) => x.score >= 0.55)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item);
}
export function searchAll(d: Data, text: string) {
  const query = fold(text),
    match = (values: unknown[]) =>
      !!query &&
      fold(
        values
          .flat()
          .filter((x) => x !== undefined && x !== null)
          .join(" "),
      ).includes(query);
  return {
    quests: d.quests.filter(
      (q) =>
        !q.mergedInto &&
        q.deletedAt === undefined &&
        match([
          q.name,
          q.city,
          q.country,
          q.hint,
          q.friend,
          q.tags,
          ...d.quests
            .filter((x) => x.mergedInto === q.id)
            .flatMap((x) => [x.name, x.hint, x.friend]),
        ]),
    ),
    visits: d.visits.filter((v) =>
      match([
        d.quests.find((q) => q.id === v.q)?.name,
        ...d.quests.filter((x) => x.mergedInto === v.q).map((x) => x.name),
        v.note,
        v.loc,
        v.friend,
        v.tags,
        d.places.find((p) => p.id === v.place)?.name,
      ]),
    ),
    places: d.places.filter(
      (p) =>
        p.deletedAt === undefined &&
        match([
          p.name,
          p.city,
          p.district,
          p.country,
          p.note,
          p.tags,
          p.friend,
          d.places.find((x) => x.id === p.cityId)?.name,
          d.places.find((x) => x.id === p.districtId)?.name,
        ]),
    ),
    tags: allTags(d).filter((t) => match([t])),
  };
}
