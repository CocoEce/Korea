import { blank, ledger } from "../src/model.ts";
import { reconcileAvatars } from "../src/avatars.ts";
import { LEGACY_GAME } from "../src/game-config.ts";
export function legacyGame() {
  const q = {
    id: "me-legacy-game",
    name: "Quête historique fictive",
    mine: true,
    c: 0,
    d: 4,
    city: "Séoul fictive",
    country: "",
    friend: "",
    hint: "",
    link: "",
  };
  const visit = (n) => ({
    id: "old-v" + n,
    q: q.id,
    base: 120,
    ordinal: n,
    rulesVersion: 1,
    time: 100 + n,
    day: "2026-01-01",
    rating: null,
    photos: n === 1 ? ["old-photo"] : [],
    note: "",
    loc: "",
  });
  let d = ledger({
    ...blank(),
    rulesVersion: 1,
    quests: [q],
    visits: Array.from({ length: 7 }, (_, i) => visit(i + 1)),
    counters: { [q.id]: 8 },
    bases: { [q.id]: 120 },
    trash: [{ visit: visit(8), deletedAt: 200 }],
    changed: 1000,
  });
  d = reconcileAvatars(d, "replay", LEGACY_GAME.thresholds, "units", {
    geography: 0,
    geographyCap: 0,
    deferEmpty: false,
  });
  const raw = JSON.parse(JSON.stringify(d));
  raw.schema = 5;
  delete raw.rulesVersion;
  delete raw.pendingEvolutions;
  delete raw.selectedAvatarId;
  raw.visits.forEach((v) => delete v.rulesVersion);
  raw.trash.forEach((x) => delete x.visit.rulesVersion);
  raw.drafts = [
    {
      id: "old-v1",
      quest: q,
      visit: { ...raw.visits[0], note: "Modification non terminée" },
    },
    {
      id: "new-v9",
      quest: q,
      visit: { ...visit(9), id: "new-v9", photos: [], rulesVersion: undefined },
    },
  ];
  return raw;
}
