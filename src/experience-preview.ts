import {
  coefficient,
  validationBase,
  visitXP,
  xp,
  type Data,
  type Q,
  type V,
} from "./model.ts";

export function effectiveVisit(d: Data, q: Q, v: V, now?: number): V {
  if (d.visits.some((w) => w.id === v.id)) return { ...v };
  return {
    ...v,
    base: validationBase(d, q),
    ordinal: (d.counters[q.id] ?? 0) + 1,
    time: now ?? v.time,
  };
}
export function experiencePreview(d: Data, q: Q, v: V) {
  const candidate = effectiveVisit(d, q, v);
  const group = d.visits.filter((w) => w.q === q.id);
  const editing = group.some((w) => w.id === v.id);
  const next = editing
    ? group.map((w) => (w.id === v.id ? candidate : w))
    : [...group, candidate];
  const ordinal = candidate.ordinal ?? next.findIndex((w) => w.id === v.id) + 1;
  const baseXP = visitXP(
    {
      ...candidate,
      photos: [],
      loc: "",
      place: undefined,
      rating: null,
      note: "",
    },
    ordinal,
  );
  return {
    editing,
    base: candidate.base,
    baseXP,
    coefficient: coefficient(ordinal),
    total: visitXP(candidate, ordinal),
    delta: xp(next) - xp(group),
  };
}
export const difficultyLocked = (d: Data, q: Q) =>
  d.bases[q.id] !== undefined ||
  (d.counters[q.id] ?? 0) > 0 ||
  d.visits.some((v) => v.q === q.id) ||
  d.trash.some((x) => x.visit.q === q.id);
