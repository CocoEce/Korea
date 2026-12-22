import {
  PROGRESSION,
  PROFILES,
  type ProgressionProfile,
} from "./progression-config.ts";
import { blank, visitXP, Place, type Data, type Q, type V } from "./model.ts";
import { reconcileAvatars } from "./avatars.ts";
import { AVATAR_RULES } from "./avatar-config.ts";
import { realizationInfluence } from "./influence.ts";
import { GAME } from "./game-config.ts";

const DAY = 86400000;
export const simulationDay = (at: number) =>
  new Date(at).toISOString().slice(0, 10);
export function simulateProgression(
  profile: ProgressionProfile,
  options: {
    start?: string;
    seed?: number;
    initialMaps?: number;
    mapsInfluence?: number;
  } = {},
) {
  const start = options.start ?? PROGRESSION.defaultStart,
    initialMaps = options.initialMaps ?? 193,
    mapsInfluence = options.mapsInfluence ?? PROGRESSION.maps.unitsPerPlace;
  let seed = options.seed ?? 42;
  const at = Date.parse(start + "T00:00:00Z");
  if (
    !Number.isFinite(at) ||
    simulationDay(at) !== start ||
    !Number.isInteger(seed) ||
    !Number.isInteger(initialMaps) ||
    initialMaps < 0 ||
    initialMaps > 10000 ||
    !Number.isFinite(mapsInfluence) ||
    mapsInfluence < 0 ||
    mapsInfluence > 1 ||
    !Number.isInteger(profile.pace) ||
    profile.pace < 0 ||
    profile.pace > 100 ||
    !Number.isInteger(profile.maps) ||
    profile.maps < 0 ||
    profile.maps > 100 ||
    [profile.repeat, profile.enrichment].some(
      (n) => !Number.isFinite(n) || n < 0 || n > 1,
    ) ||
    profile.mix.length !== 5 ||
    profile.mix.some((n) => !Number.isFinite(n) || n < 0) ||
    !profile.mix.some((n) => n > 0)
  )
    throw Error("Hypothèses de simulation invalides");
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const weighted = (weights: number[]) => {
    let value = random() * weights.reduce((n, w) => n + w, 0),
      i = 0;
    while (i < weights.length - 1 && value >= weights[i]) value -= weights[i++];
    return i;
  };
  const d: Data = { ...blank(), quests: [], events: [], geoEvents: [] };
  const daily: {
    at: number;
    day: string;
    xp: number;
    questXP: number;
    mapsXP: number;
    units: number[];
    categoryXP: number[];
  }[] = [];
  const units = [0, 0, 0, 0, 0],
    categoryXP = [0, 0, 0, 0, 0];
  let serial = 0,
    maps = 0,
    score = 0,
    questXP = 0;
  function addMaps(count: number, when: number) {
    if (!count) return;
    maps += count;
    const delta = count * PROGRESSION.maps.xp;
    score += delta;
    d.places.push(
      Place.parse({
        id: "sim-geo-" + serial,
        name: "Lot de lieux fictifs",
        kind: "address",
        source: "google-maps",
        discoveredAt: when,
        geoXP: delta,
      }),
    );
    d.geoEvents.push({
      id: "sim-geo-" + serial,
      place: "sim-geo-" + serial++,
      sequence: serial,
      at: when,
      delta,
      action: "discovery",
    });
  }
  addMaps(initialMaps, at);
  for (let day = 0; day < PROGRESSION.weeks * 7; day++) {
    const when = at + day * DAY;
    // Distribute each week's experiences across its seven days.
    const count =
      Math.floor((((day % 7) + 1) * profile.pace) / 7) -
      Math.floor(((day % 7) * profile.pace) / 7);
    for (let i = 0; i < count; i++) {
      const c = weighted(profile.mix),
        prior = d.quests.filter((q) => q.c === c);
      const reuse = !!prior.length && random() < profile.repeat;
      const q: Q = reuse
        ? prior[Math.floor(random() * prior.length)]
        : {
            id: "me-sim-" + serial++,
            name: "Expérience fictive",
            c,
            d: weighted(PROGRESSION.difficultyWeights),
            mine: true,
            city: "",
            country: "",
            hint: "",
            friend: "",
            link: "",
          };
      if (!reuse) d.quests.push(q);
      const ordinal = (d.counters[q.id] ?? 0) + 1;
      const v: V = {
        id: "sim-v-" + serial++,
        q: q.id,
        base: d.bases[q.id] ?? GAME.costs[q.d],
        ordinal,
        day: simulationDay(when),
        time: when + i + 1,
        photos: random() < profile.enrichment ? ["sim-photo"] : [],
        rating: random() < profile.enrichment ? 15 : null,
        loc: random() < profile.enrichment ? "Lieu fictif" : "",
        note: random() < profile.enrichment ? "Récit fictif" : "",
      };
      d.visits.push(v);
      d.bases[q.id] = v.base;
      d.counters[q.id] = ordinal;
      const delta = visitXP(v);
      d.events.push({
        id: "sim-xp-" + serial++,
        visit: v.id,
        q: q.id,
        c,
        at: v.time,
        sequence: serial,
        delta,
        action: "realization",
        reason: "gain",
      });
      score += delta;
      questXP += delta;
      categoryXP[c] += delta;
      units[c] += realizationInfluence(v) / v.base;
    }
    if (day % 7 === 6) addMaps(profile.maps, when + 1000);
    daily.push({
      at: when + DAY - 1,
      day: simulationDay(when),
      xp: score,
      questXP,
      mapsXP: maps * PROGRESSION.maps.xp,
      units: units.slice(),
      categoryXP: categoryXP.slice(),
    });
  }
  const curves = PROGRESSION.curves.map((curve) => {
    const choices = reconcileAvatars(d, "replay", curve.thresholds, "units", {
      geography: mapsInfluence,
      geographyCap: PROGRESSION.maps.cap,
    }).avatarChoices;
    const levelAt = (xp: number) =>
      curve.thresholds.filter((n) => n <= xp).length;
    const weekly = daily
      .filter((_, i) => i % 7 === 6)
      .map((p, i) => ({
        ...p,
        week: i + 1,
        level: levelAt(p.xp),
        gain: p.xp - (i ? daily[i * 7 - 1].xp : 0),
      }));
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date(at),
        day = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + i + 1);
      const last = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ).getUTCDate();
      date.setUTCDate(Math.min(day, last));
      const p = daily.filter((p) => p.at < +date).at(-1) ?? daily[0];
      return { month: i + 1, day: p.day, xp: p.xp, level: levelAt(p.xp) };
    });
    const reached = daily.find((p) => p.xp >= curve.final);
    return {
      ...curve,
      weekly,
      months,
      evolutions: AVATAR_RULES.levels.map((level) => {
        const choice = choices.find((c) => c.level === level);
        return {
          level,
          day: choice?.at == null ? null : simulationDay(choice.at),
          score: choice?.score ?? null,
        };
      }),
      finalDay: reached?.day ?? null,
      finalWeek: reached ? Math.floor((reached.at - at) / DAY / 7) + 1 : null,
    };
  });
  return {
    profile,
    start,
    seed: options.seed ?? 42,
    initialMaps,
    mapsInfluence,
    mapsCap: PROGRESSION.maps.cap,
    experiences: d.visits.length,
    zeroXPExperiences: d.visits.filter((v) => visitXP(v) === 0).length,
    final: daily.at(-1)!,
    daily,
    curves,
  };
}
export const compareProgression = (
  options: Parameters<typeof simulateProgression>[1] = {},
) => PROFILES.map((profile) => simulateProgression(profile, options));
