import { GAME, LEGACY_GAME } from "./game-config.ts";

// Comparaisons internes ; la courbe active reste définie dans GAME.
export const PROGRESSION = {
  weeks: 26,
  targetWeek: 26 * 0.8,
  defaultStart: "2027-03-01",
  difficultyWeights: [25, 40, 25, 8, 2],
  maps: {
    xp: GAME.influence.geographyUnitXP,
    unitsPerPlace: GAME.influence.geography,
    cap: GAME.influence.geographyCap,
  },
  curves: [
    {
      id: "current",
      name: "Ancienne",
      final: 528,
      power: 1,
      color: "#87968b",
      thresholds: LEGACY_GAME.thresholds,
    },
    ...[
      {
        id: "gentle",
        name: "Douce",
        final: 7000,
        power: 1.3,
        color: "#a56b31",
      },
      {
        id: "balanced",
        name: "Équilibrée",
        final: 8000,
        power: 1.6,
        color: "#155c51",
      },
      {
        id: "long",
        name: "Longue",
        final: 10000,
        power: 1.9,
        color: "#745b8c",
      },
    ].map((c) => ({
      ...c,
      thresholds: Array.from({ length: 30 }, (_, i) =>
        Math.round(c.final * (i / 29) ** c.power),
      ),
    })),
  ],
};
export const PROFILES = [
  {
    id: "occasional",
    name: "Voyageur occasionnel",
    pace: 3,
    repeat: 0.3,
    enrichment: 0.25,
    mix: [1, 1, 1, 1, 1],
    maps: 1,
  },
  {
    id: "balanced",
    name: "Voyageur équilibré",
    pace: 7,
    repeat: 0.25,
    enrichment: 0.6,
    mix: [1, 1, 1, 1, 1],
    maps: 2,
  },
  {
    id: "food",
    name: "Amateur de gastronomie",
    pace: 9,
    repeat: 0.45,
    enrichment: 0.6,
    mix: [7, 1, 1, 1, 1],
    maps: 2,
  },
  {
    id: "snack",
    name: "Amateur de supérette",
    pace: 10,
    repeat: 0.55,
    enrichment: 0.45,
    mix: [1, 1, 1, 8, 1],
    maps: 1,
  },
  {
    id: "culture",
    name: "Explorateur culturel",
    pace: 7,
    repeat: 0.2,
    enrichment: 0.6,
    mix: [1, 6, 3, 1, 1],
    maps: 3,
  },
  {
    id: "local",
    name: "Vie locale",
    pace: 8,
    repeat: 0.35,
    enrichment: 0.6,
    mix: [1, 1, 1, 1, 8],
    maps: 2,
  },
  {
    id: "maps",
    name: "Beaucoup de lieux Maps",
    pace: 7,
    repeat: 0.25,
    enrichment: 0.6,
    mix: [1, 1, 1, 1, 1],
    maps: 30,
  },
  {
    id: "photos",
    name: "Photos et évaluations",
    pace: 7,
    repeat: 0.25,
    enrichment: 0.95,
    mix: [1, 1, 1, 1, 1],
    maps: 2,
  },
];
export type ProgressionProfile = (typeof PROFILES)[number];
