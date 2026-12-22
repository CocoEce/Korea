import { GAME } from "./game-config.ts";
import { coefficient, type Data, type V } from "./model.ts";
// Une édition enrichit les XP mais ne constitue pas une réalisation supplémentaire.
export function realizationInfluence(v: V) {
  return Math.min(
    v.xpLock?.scale ?? v.base * coefficient(v.ordinal ?? 1, v.rulesVersion),
    v.legacyXP ?? v.xpLock?.xp ?? Infinity,
  );
}
export function categoryInfluence(
  d: Data,
  since: number,
  method: "raw" | "units" | "sqrt" = GAME.influence.method,
  weights = GAME.influence.weights,
) {
  const historical = [0, 0, 0, 0, 0],
    recent = [0, 0, 0, 0, 0];
  for (const v of d.visits) {
    const c = d.quests.find((q) => q.id === v.q)!.c;
    const score = realizationInfluence(v);
    const scale =
      method === "raw" ? 1 : method === "sqrt" ? Math.sqrt(v.base) : v.base;
    const events = d.events.filter(
      (e) => e.visit === v.id && e.action === "realization",
    );
    const earned = events.length
      ? Math.max(
          0,
          Math.min(
            score,
            events
              .filter((e) => e.at >= since)
              .reduce((n, e) => n + e.delta, 0),
          ),
        )
      : v.time >= since
        ? score
        : 0;
    historical[c] += (score / scale) * (weights[c] ?? 1);
    recent[c] += (earned / scale) * (weights[c] ?? 1);
  }
  const sum = (a: number[]) => a.reduce((n, x) => n + x, 0),
    h = sum(historical),
    r = sum(recent);
  return historical.map((x, i) =>
    r
      ? (GAME.influence.recent * recent[i]) / r +
        GAME.influence.historical * (h ? x / h : 0)
      : h
        ? x / h
        : 0,
  );
}
