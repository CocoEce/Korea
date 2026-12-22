import test from "node:test";
import assert from "node:assert/strict";
import { blank } from "../src/model.ts";
import { visibleQuests, initialQuestView } from "../src/quest-view.ts";
test("Les favoris précèdent les autres quêtes sans masquer la file", () => {
  const d = blank();
  d.quests = ["Alpha", "Zulu", "Beta"].map((name, i) => ({
    id: "me-" + i,
    name,
    c: 0,
    d: 1,
    mine: true,
    city: "",
    country: "",
    friend: "",
    hint: "",
    link: "",
  }));
  d.stars = ["me-1"];
  assert.deepEqual(
    visibleQuests(d, { ...initialQuestView, sort: "name" }).map((q) => q.name),
    ["Zulu", "Alpha", "Beta"],
  );
  d.stars = [];
  assert.deepEqual(
    visibleQuests(d, { ...initialQuestView, sort: "name" }).map((q) => q.name),
    ["Alpha", "Beta", "Zulu"],
  );
});
