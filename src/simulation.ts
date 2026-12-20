import { reconcileAvatars } from "./avatars.ts";
import { avatarAt, AVATAR_RULES } from "./avatar-config.ts";
import { GAME } from "./game-config.ts";
import { blank, total, Place, type Data } from "./model.ts";
import { recordTransition } from "./lifecycle.ts";
import { discoverPlace } from "./geography.ts";
import { categoryInfluence } from "./influence.ts";
export type Scenario = {
  name: string;
  seed: number;
  weeks: number;
  pace: number;
  repeat: number;
  enrichment: number;
  geography: number;
  mix: number[];
  thresholds: number[];
};
export function simulate(options: Partial<Scenario> = {}) {
  const config: Scenario = {
    name: "Équilibré",
    seed: 42,
    weeks: 26,
    pace: 4,
    repeat: 0.3,
    enrichment: 0.5,
    geography: 1,
    mix: [1, 1, 1, 1, 1],
    thresholds: GAME.thresholds,
    ...options,
  };
  if (
    !Number.isInteger(config.seed) ||
    !Number.isInteger(config.weeks) ||
    config.weeks < 1 ||
    config.weeks > 52 ||
    !Number.isInteger(config.pace) ||
    config.pace < 0 ||
    config.pace > 100 ||
    !Number.isInteger(config.geography) ||
    config.geography < 0 ||
    config.geography > 100 ||
    [config.repeat, config.enrichment].some(
      (n) => !Number.isFinite(n) || n < 0 || n > 1,
    ) ||
    !Array.isArray(config.mix) ||
    config.mix.length !== 5 ||
    config.mix.some((n) => !Number.isFinite(n) || n < 0) ||
    config.mix.reduce((n, x) => n + x, 0) <= 0 ||
    !Array.isArray(config.thresholds) ||
    config.thresholds.length !== 30 ||
    config.thresholds.some(
      (n, i) =>
        !Number.isFinite(n) || n < 0 || (i > 0 && n < config.thresholds[i - 1]),
    )
  )
    throw Error("Scénario de simulation invalide");
  let seed = config.seed;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  let d: Data = blank(),
    serial = 0,
    lastMilestone = Date.UTC(2027, 0, 1);
  const milestones: {
      level: number;
      day: string;
      avatar: string;
      influences: Record<string, number[]>;
    }[] = [],
    timeline: {
      week: number;
      day: string;
      xp: number;
      level: number;
      influence: number[];
      avatar: string;
    }[] = [];
  const reached = new Set<number>();
  for (let week = 0; week < config.weeks; week++) {
    const at = Date.UTC(2027, 0, 1 + week * 7),
      day = new Date(at).toISOString().slice(0, 10);
    for (let n = 0; n < config.pace; n++) {
      let choice = random() * config.mix.reduce((n, x) => n + x, 0),
        c = 0;
      for (; c < 4 && choice >= config.mix[c]; c++) choice -= config.mix[c];
      const prior = d.quests.filter((q) => q.c === c),
        reuse = prior.length && random() < config.repeat;
      const q = reuse
        ? prior[Math.floor(random() * prior.length)]
        : {
            id: "me-sim-" + serial++,
            name: "Découverte fictive",
            c,
            d: Math.floor(random() * 5),
            hint: "",
            city: "",
            country: "",
            friend: "",
            link: "",
            mine: true,
          };
      const ordinal = (d.counters[q.id] ?? 0) + 1;
      const v = {
        id: "sim-v-" + serial++,
        q: q.id,
        ordinal,
        base: d.bases[q.id] ?? GAME.costs[q.d],
        day,
        time: at + n,
        photos: random() < config.enrichment ? ["sim-photo-" + serial++] : [],
        loc: random() < config.enrichment ? "Lieu fictif" : "",
        rating: random() < config.enrichment ? Math.floor(random() * 21) : null,
        note: random() < config.enrichment ? "Souvenir fictif" : "",
      };
      d = recordTransition(
        d,
        {
          ...d,
          quests: reuse ? d.quests : [...d.quests, q],
          visits: [...d.visits, v],
          bases: { ...d.bases, [q.id]: v.base },
          counters: { ...d.counters, [q.id]: ordinal },
        },
        at + n,
        config.thresholds,
      );
    }
    for (let n = 0; n < config.geography; n++) {
      const kind = (["address", "district", "city"] as const)[
        Math.floor(random() * 3)
      ];
      const p = Place.parse({
        id: "sim-p-" + serial++,
        name: "Lieu fictif",
        kind,
      });
      const next = { ...d, places: [...d.places, p] };
      d = recordTransition(
        d,
        discoverPlace(next, p.id, at),
        at,
        config.thresholds,
      );
    }
    const score = total(d),
      level = Math.max(1, config.thresholds.filter((n) => n <= score).length);
    const influence = categoryInfluence(d, lastMilestone);
    for (const milestone of [...AVATAR_RULES.levels, 30].filter(
      (m) => m <= level && !reached.has(m),
    )) {
      milestones.push({
        level: milestone,
        day,
        avatar: avatarAt(d.avatarChoices, milestone).id,
        influences: Object.fromEntries(
          (["raw", "units", "sqrt"] as const).map((method) => [
            method,
            categoryInfluence(d, lastMilestone, method),
          ]),
        ),
      });
      reached.add(milestone);
      lastMilestone = at;
    }
    timeline.push({
      week: week + 1,
      day,
      xp: score,
      level,
      influence,
      avatar: avatarAt(d.avatarChoices, level).id,
    });
  }
  const evolutions = Object.fromEntries(
    ["raw", "units", "sqrt"].map((method) => {
      const counts = [0, 0, 0, 0, 0, 0];
      for (const m of milestones) {
        const values = m.influences[method],
          maximum = Math.max(...values);
        counts[maximum > 0 ? values.indexOf(maximum) : 5]++;
      }
      return [method, counts];
    }),
  );
  const avatarComparisons = Object.fromEntries(
    (["raw", "units", "sqrt"] as const).map((method) => [
      method,
      reconcileAvatars(
        { ...d, avatarChoices: [] },
        "replay",
        config.thresholds,
        method,
      ).avatarChoices,
    ]),
  );
  return { config, timeline, milestones, evolutions, avatarComparisons };
}
