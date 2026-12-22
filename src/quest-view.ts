import { type Data, type Q, costs } from "./model.ts";
import { fold } from "./search.ts";
export type QuestSort = "name" | "difficulty" | "xp" | "added";
export type QuestView = {
  category: number;
  mode: 0 | 1;
  envyCategory: number;
  query: string;
  city: string;
  difficulty: string;
  tag: string;
  sort: QuestSort;
};
export const initialQuestView: QuestView = {
  category: 0,
  mode: 0,
  envyCategory: -1,
  query: "",
  city: "",
  difficulty: "",
  tag: "",
  sort: "added",
};
export const questRealized = (d: Data, q: Q) =>
  (d.counters[q.id] ?? 0) > 0 ||
  d.visits.some((v) => v.q === q.id) ||
  d.trash.some((x) => x.visit.q === q.id);
export function visibleQuests(d: Data, view: QuestView) {
  return d.quests
    .filter(
      (q) =>
        !q.archived &&
        q.deletedAt === undefined &&
        !d.hidden.includes(q.id) &&
        !questRealized(d, q) &&
        (view.mode === 1
          ? d.stars.includes(q.id) &&
            (view.envyCategory < 0 || q.c === view.envyCategory)
          : q.c === view.category) &&
        (!view.city || q.city === view.city) &&
        (view.difficulty === "" || q.d === Number(view.difficulty)) &&
        (!view.tag || q.tags?.includes(view.tag)) &&
        fold(
          [
            q.name,
            q.hint,
            q.friend,
            q.ko,
            q.city,
            q.country,
            ...(q.tags ?? []),
          ].join(" "),
        ).includes(fold(view.query)),
    )
    .sort((a, b) =>
      view.sort === "name"
        ? a.name.localeCompare(b.name, "fr")
        : view.sort === "difficulty"
          ? a.d - b.d || a.name.localeCompare(b.name, "fr")
          : view.sort === "xp"
            ? costs[b.d] - costs[a.d] || a.name.localeCompare(b.name, "fr")
            : (b.addedAt ?? 0) - (a.addedAt ?? 0),
    );
}
