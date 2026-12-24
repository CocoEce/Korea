import test from "node:test";
import assert from "node:assert/strict";
import { blank, isTripStarted, migrate } from "../src/model.ts";

test("Mode pré-départ Noël : nouvel état verrouillé, anciens carnets avec souvenirs restent débloqués", () => {
  const fresh = blank();
  assert.equal(fresh.tripStarted, false);
  assert.equal(isTripStarted(fresh), false);

  const started = migrate({ ...fresh, tripStarted: true });
  assert.equal(started.tripStarted, true);
  assert.equal(isTripStarted(started), true);

  // Un ancien carnet (sans champ tripStarted) contenant déjà un souvenir reste débloqué
  const legacyWithVisit = migrate({
    ...blank(),
    tripStarted: undefined,
    quests: [
      {
        id: "me-1",
        name: "Bibimbap",
        c: 0,
        d: 1,
        mine: true,
        hint: "",
        city: "",
        country: "",
        friend: "",
        link: "",
      },
    ],
    visits: [
      {
        id: "v-1",
        q: "me-1",
        day: "2026-08-01",
        loc: "",
        rating: 18,
        note: "",
        photos: [],
        time: 1000,
        base: 20,
      },
    ],
  });
  assert.equal(isTripStarted(legacyWithVisit), true);
});
