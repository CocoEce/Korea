import { State, visitXP, bonus, coefficient, type Data } from "./model.ts";
import { normalizeTags } from "./search.ts";
export function mergeQuests(
  d: Data,
  source: string,
  target: string,
  at = Date.now(),
): Data {
  const a = d.quests.find((q) => q.id === source),
    b = d.quests.find((q) => q.id === target);
  if (!a || !b || source === target || a.mergedInto || b.mergedInto)
    throw Error("Choisir deux quêtes distinctes actives");
  const group = [...d.visits, ...d.trash.map((x) => x.visit)]
    .filter((v) => v.q === source || v.q === target)
    .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  const adjust = (v: Data["visits"][number]) =>
    v.q === source || v.q === target
      ? {
          ...v,
          q: target,
          originQuest: v.originQuest ?? v.q,
          ordinal: group.findIndex((w) => w.id === v.id) + 1,
          xpLock: v.xpLock ?? {
            xp: visitXP(v),
            bonus: bonus(v),
            scale: v.base * coefficient(v.ordinal ?? 1),
          },
        }
      : v;
  const op = {
    id: crypto.randomUUID(),
    source,
    target,
    at,
    revision: d.revision + 1,
    snapshot: JSON.stringify({
      ...d,
      merges: d.merges.map((m) => ({ ...m, snapshot: "" })),
    }),
  };
  return {
    ...d,
    merges: [...d.merges.map((m) => ({ ...m, snapshot: "" })), op],
    quests: d.quests.map((q) =>
      q.id === source
        ? { ...q, archived: true, mergedInto: target }
        : q.id === target
          ? {
              ...q,
              photos: [...new Set([...(q.photos ?? []), ...(a.photos ?? [])])],
              cover: q.cover ?? a.cover,
              tags: normalizeTags([...(q.tags ?? []), ...(a.tags ?? [])]),
              friend: [...new Set([q.friend, a.friend].filter(Boolean))].join(
                " · ",
              ),
            }
          : q.mergedInto === source
            ? { ...q, mergedInto: target }
            : q,
    ),
    visits: d.visits.map(adjust),
    trash: d.trash.map((x) => ({ ...x, visit: adjust(x.visit) })),
    drafts: d.drafts.map((x) =>
      x.quest.id === source
        ? {
            ...x,
            quest: {
              ...x.quest,
              id: target,
              mine: b.mine,
              name: b.name,
              c: b.c,
              d: b.d,
              tags: normalizeTags([...(x.quest.tags ?? []), ...(b.tags ?? [])]),
              friend: [
                ...new Set([x.quest.friend, b.friend].filter(Boolean)),
              ].join(" · "),
            },
            visit: x.visit ? { ...x.visit, q: target } : null,
          }
        : x,
    ),
    stars: [...new Set(d.stars.map((id) => (id === source ? target : id)))],
    hearts: [...new Set(d.hearts.map((id) => (id === source ? target : id)))],
    hidden: d.hidden.filter((id) => id !== source),
    counters: {
      ...d.counters,
      [target]: (d.counters[source] ?? 0) + (d.counters[target] ?? 0),
    },
    tiers: d.tiers.map((t) => {
      const items = t.items.filter((x) => x.q !== source);
      const old = t.items.find((x) => x.q === source);
      if (old && !items.some((x) => x.q === target))
        items.push({ ...old, q: target });
      return { ...t, items };
    }),
  };
}
export function undoMerge(d: Data, id: string): Data {
  const op = d.merges.find((m) => m.id === id && !m.undone);
  if (!op?.snapshot || op.revision !== d.revision)
    throw Error(
      "Récupération immédiate indisponible après d’autres modifications. Utilise une sauvegarde antérieure.",
    );
  const before = State.parse(JSON.parse(op.snapshot));
  return {
    ...before,
    revision: d.revision,
    merges: d.merges.map((m) =>
      m.id === id ? { ...m, undone: true, snapshot: "" } : m,
    ),
  };
}
