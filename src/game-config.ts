export const LEGACY_GAME = {
  repeat: [1, 0.5, 0.25, 0.1],
  thresholds: Array.from({ length: 30 }, (_, i) => Math.round((i * 528) / 29)),
};
// Règles validées ; les réalisations historiques gardent leur version.
export const GAME = {
  version: 2 as const,
  defaultDifficulty: 1,
  costs: [10, 20, 40, 80, 120],
  difficulties: ["Facile", "Classique", "Rare", "Épique", "Légendaire"],
  repeat: [1, 0.5, 0.25, 0.1],
  repeatTail: 0.1,
  bonus: { photo: 0.3, location: 0.2, rating: 0.2, note: 0.1 },
  geography: { address: 5, district: 20, city: 50 },
  thresholds: Array.from({ length: 30 }, (_, i) =>
    Math.round(10000 * (i / 29) ** 1.9),
  ),
  influence: {
    recent: 0.7,
    historical: 0.3,
    weights: [1, 1, 1, 1, 1],
    method: "units" as "units" | "raw" | "sqrt",
    geography: 0.05,
    geographyCap: 0.1,
    geographyUnitXP: 10,
  },
  trophies: { first: 1, category: 3, categories: 5, photos: 5, level: 30 },
  map: {
    tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap contributors",
  },
};
