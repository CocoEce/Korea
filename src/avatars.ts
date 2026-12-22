import {
  AVATARS,
  AVATAR_RULES,
  avatarAt,
  type AvatarUnlock,
} from "./avatar-config.ts";
import { GAME } from "./game-config.ts";
import type { Data } from "./model.ts";
import { realizationInfluence } from "./influence.ts";
import { total } from "./xp.ts";

const normalized = (a: number[]) => {
  const sum = a.reduce((s, n) => s + n, 0);
  return a.map((n) => (sum ? n / sum : 0));
};
export function chooseBranch(historical: number[], recent: number[]) {
  const h = normalized(historical),
    r = normalized(recent);
  const hasH = h.some(Boolean),
    hasR = r.some(Boolean);
  const score = h.map((n, i) =>
    hasH && hasR
      ? GAME.influence.historical * n + GAME.influence.recent * r[i]
      : hasR
        ? r[i]
        : n,
  );
  const compare = (a: number, b: number) => {
    for (const values of [score, r, h]) {
      const gap = values[b] - values[a];
      if (Math.abs(gap) > 1e-10) return gap;
    }
    return a - b;
  };
  const branch = [0, 1, 2, 3].sort(compare)[0];
  return { branch, score, recent: r, historical: h };
}

// Replay dans l'ordre append-only. L'index départage les timestamps identiques.
// Les contributions récentes sont retirées au prorata d'une correction ; les
// transferts et restaurations reprennent leur âge, sans fabriquer une réalisation.
export function reconcileAvatars(
  d: Data,
  mode: "live" | "replay" = "replay",
  thresholds = GAME.thresholds,
  method: "raw" | "units" | "sqrt" = GAME.influence.method,
  options: {
    geography?: number;
    geographyCap?: number;
    deferEmpty?: boolean;
  } = {},
): Data {
  const geography = options.geography ?? GAME.influence.geography,
    geographyCap = options.geographyCap ?? GAME.influence.geographyCap,
    deferEmpty = options.deferEmpty ?? true;
  const choices = [...d.avatarChoices];
  const previouslyAcquired = new Set(choices.map((c) => c.avatarId));
  const places = new Map(d.places.map((p) => [p.id, p]));
  const pieces = new Map<
    string,
    { c: number; xp: number; base: number; recent: number }
  >();
  const removed = new Map<
    string,
    { c: number; xp: number; base: number; recent: number }
  >();
  const visits = new Map(
    [...d.visits, ...d.trash.map((x) => x.visit)].map((v) => [v.id, v]),
  );
  const quests = new Map(d.quests.map((q) => [q.id, q]));
  const entries = [
    ...d.events.map((e, i) => ({
      ...e,
      order: e.sequence ?? i,
      key: e.visit ?? "quest-" + e.q,
      geo: false,
    })),
    ...d.geoEvents.map((e, i) => ({
      ...e,
      q: "",
      c: places.get(e.place)?.source === "google-maps" ? -1 : -2,
      order: e.sequence ?? d.events.length + i,
      key: "geo-" + e.place,
      geo: true,
    })),
  ].sort((a, b) => a.at - b.at || a.order - b.order);
  const influence = () => {
    const historical = [0, 0, 0, 0],
      recent = [0, 0, 0, 0];
    for (const p of pieces.values()) {
      const branch = AVATAR_RULES.categoryBranch[p.c];
      if (branch === undefined) continue;
      const scale =
        method === "raw" ? 1 : method === "sqrt" ? Math.sqrt(p.base) : p.base;
      historical[branch] +=
        (Math.max(0, p.xp) / scale) * (GAME.influence.weights[p.c] ?? 1);
      recent[branch] +=
        (Math.max(0, Math.min(p.xp, p.recent)) / scale) *
        (GAME.influence.weights[p.c] ?? 1);
    }
    // Geography is a separate, bounded contribution. With no quest influence
    // in a window it cannot select a branch on its own.
    for (const [vector, field] of [
      [historical, "xp"],
      [recent, "recent"],
    ] as const) {
      const quests = vector.reduce((n, x) => n + x, 0);
      const geo = [...pieces.values()]
        .filter((p) => p.c === -1)
        .reduce(
          (n, p) =>
            n +
            (Math.max(0, p[field]) / GAME.influence.geographyUnitXP) *
              geography,
          0,
        );
      vector[2] += Math.min(geo, quests * geographyCap);
    }
    return chooseBranch(historical, recent);
  };
  let score = 0;
  const reached = new Set<number>();
  const waiting = new Set<number>();
  const resolve = (e: (typeof entries)[number], reconstructed: boolean) => {
    for (const next of [...waiting].sort((a, b) => a - b)) {
      if (score < thresholds[next - 1] - 1e-9) continue;
      const result = influence();
      if (deferEmpty && !result.historical.some((n) => n > 1e-10)) break;
      if (!choices.some((c) => c.level === next)) {
        const branch = AVATAR_RULES.branches[result.branch];
        const avatar = AVATARS.find(
          (a) => a.levelMin === next && a.category === branch,
        )!;
        choices.push({
          level: next,
          avatarId: avatar.id,
          at: reconstructed ? null : e.at,
          rules:
            d.rulesVersion === 1
              ? "realizations-70-30-v1"
              : AVATAR_RULES.version,
          source: reconstructed ? "reconstruction" : mode,
          score: result.score,
          recent: result.recent,
          historical: result.historical,
        });
      }
      waiting.delete(next);
      for (const p of pieces.values()) p.recent = 0;
      for (const p of removed.values()) p.recent = 0;
    }
  };
  for (const e of entries) {
    const key = e.key;
    const v = visits.get(key);
    const base = v?.base ?? d.bases[e.q] ?? GAME.costs[quests.get(e.q)?.d ?? 1];
    const oldKey =
      !pieces.has(key) && pieces.has("quest-" + e.q) ? "quest-" + e.q : key;
    const previous = pieces.get(oldKey) ?? { c: e.c, xp: 0, recent: 0, base };
    const real =
      e.action === "realization" ||
      e.action === "bonus" ||
      e.action === "discovery";
    const reconstructed =
      e.action === "migration" || (!e.action && e.delta > 0);
    if (e.delta <= 0) {
      if (e.delta < 0 && e.action !== "bonus") {
        const ratio = previous.xp ? Math.min(1, -e.delta / previous.xp) : 0;
        removed.set(key, {
          ...previous,
          xp: Math.min(previous.xp, -e.delta),
          recent: previous.recent * ratio,
        });
        pieces.set(oldKey, {
          ...previous,
          xp: Math.max(0, previous.xp + e.delta),
          recent: Math.max(0, previous.recent * (1 - ratio)),
        });
      }
      score = Math.max(0, score + e.delta);
      continue;
    }
    let remaining = e.delta;
    const carried = !real && !reconstructed ? removed.get(key) : undefined;
    while (remaining > 1e-9) {
      const next = AVATAR_RULES.levels.find((n) => !reached.has(n));
      const slice =
        next && (real || reconstructed)
          ? Math.min(remaining, Math.max(0, thresholds[next - 1] - score))
          : remaining;
      {
        const p = pieces.get(key) ?? { c: e.c, xp: 0, recent: 0, base };
        const credit =
          e.action === "bonus"
            ? 0
            : carried
              ? carried.xp
              : real || reconstructed
                ? e.geo
                  ? e.delta
                  : v
                    ? realizationInfluence(v)
                    : e.delta
                : 0;
        pieces.set(key, {
          ...p,
          c: e.c,
          xp: p.xp + (credit * slice) / e.delta,
          recent:
            p.recent +
            (real || reconstructed
              ? (credit * slice) / e.delta
              : carried
                ? (Math.min(carried.recent, carried.xp) * slice) / e.delta
                : 0),
        });
      }
      score += slice;
      remaining -= slice;
      if (
        next &&
        (real || reconstructed) &&
        score >= thresholds[next - 1] - 1e-9
      ) {
        reached.add(next);
        if (!choices.some((c) => c.level === next)) waiting.add(next);
        else {
          for (const p of pieces.values()) p.recent = 0;
          for (const p of removed.values()) p.recent = 0;
        }
      }
      if (real || reconstructed) resolve(e, reconstructed);
    }
    if (carried) removed.delete(key);
  }
  const currentLevel = Math.max(1, thresholds.filter((n) => n <= score).length);
  const acquired = choices.sort((a, b) => a.level - b.level);
  const newest = acquired
    .filter(
      (c) => !previouslyAcquired.has(c.avatarId) && c.level <= currentLevel,
    )
    .at(-1);
  const selected = newest?.avatarId ?? d.selectedAvatarId;
  return {
    ...d,
    avatarChoices: acquired,
    pendingEvolutions: [...waiting]
      .filter(
        (n) =>
          thresholds[n - 1] <= score && !acquired.some((c) => c.level === n),
      )
      .sort((a, b) => a - b) as Data["pendingEvolutions"],
    selectedAvatarId: avatarAt(acquired, currentLevel, selected).id,
  };
}
export function selectAcquiredAvatar(d: Data, id: string): Data {
  const currentLevel = Math.max(
    1,
    GAME.thresholds.filter((n) => n <= total(d)).length,
  );
  const avatar = AVATARS.find((a) => a.id === id);
  if (
    !avatar ||
    avatar.levelMin > currentLevel ||
    (id !== AVATARS[0].id && !d.avatarChoices.some((c) => c.avatarId === id))
  )
    throw Error("Cet avatar n’est pas disponible à ton niveau actuel");
  return { ...d, selectedAvatarId: id };
}
