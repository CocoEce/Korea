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
  const existing = d.visits.find((w) => w.id === v.id);
  if (existing)
    return {
      ...v,
      base: existing.base,
      ordinal: existing.ordinal,
      rulesVersion: existing.rulesVersion,
      xpLock: existing.xpLock,
      legacyXP: existing.legacyXP,
      legacyBonus: existing.legacyBonus,
    };
  return {
    ...v,
    rulesVersion: 2,
    xpLock: undefined,
    legacyXP: undefined,
    legacyBonus: undefined,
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
    coefficient: coefficient(ordinal, candidate.rulesVersion),
    total: visitXP(candidate, ordinal),
    delta: xp(next) - xp(group),
  };
}
export const difficultyLocked = (d: Data, q: Q) =>
  d.bases[q.id] !== undefined ||
  (d.counters[q.id] ?? 0) > 0 ||
  d.visits.some((v) => v.q === q.id) ||
  d.trash.some((x) => x.visit.q === q.id);
