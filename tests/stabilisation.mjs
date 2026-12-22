import test from "node:test";
import assert from "node:assert/strict";
import { MutationQueue } from "../src/mutation-queue.ts";
import { blank, total, Place } from "../src/model.ts";
import { recordTransition } from "../src/lifecycle.ts";
import { categoryInfluence } from "../src/influence.ts";

test("FIFO : les mutations calculent leur résultat après les écritures précédentes", async () => {
  const queue = new MutationQueue();
  let data = { rating: null, photos: [], tab: "edition" },
    release;
  const first = queue.enqueue(async () => {
    await new Promise((ok) => (release = ok));
    data = { ...data, rating: 0 };
  });
  const second = queue.enqueue(async () => {
    data = { ...data, photos: ["p"] };
  });
  const third = queue.enqueue(async () => {
    data = { ...data, tab: "journal" };
  });
  await Promise.resolve();
  assert.equal(queue.pending, 3);
  release();
  await Promise.all([first, second, third]);
  assert.deepEqual(data, { rating: 0, photos: ["p"], tab: "journal" });
  assert.equal(queue.pending, 0);
});
test("Une erreur reste visible et ne bloque pas la mutation suivante", async () => {
  const queue = new MutationQueue();
  let saved = false;
  const failed = queue.enqueue(async () => {
    throw Error("quota");
  });
  const next = queue.enqueue(async () => {
    saved = true;
  });
  await assert.rejects(failed, /quota/);
  await next;
  assert.equal(saved, true);
});
test("Une validation en vol n’est exécutée qu’une fois, les actions suivantes restent possibles", async () => {
  const queue = new MutationQueue();
  let count = 0;
  const work = async () => {
    count++;
  };
  await Promise.all([
    queue.enqueue(work, "finish"),
    queue.enqueue(work, "finish"),
  ]);
  assert.equal(count, 1);
  await queue.enqueue(work, "finish");
  assert.equal(count, 2);
});
test("Adresse associée : bonus positif, neutre et négatif sans nouvelle influence", () => {
  const q = {
    id: "me-test",
    name: "Fictif",
    c: 0,
    d: 2,
    city: "",
    country: "",
    friend: "",
    link: "",
    hint: "",
    mine: true,
  };
  const v = {
    id: "v",
    q: q.id,
    base: 40,
    ordinal: 1,
    time: 100,
    day: "2026-01-01",
    rating: null,
    photos: [],
    note: "",
    loc: "",
  };
  let d = recordTransition(
    blank(),
    {
      ...blank(),
      quests: [q],
      visits: [v],
      places: [
        Place.parse({ id: "p1", name: "Fictif A", kind: "address" }),
        Place.parse({ id: "p2", name: "Fictif B", kind: "address" }),
      ],
    },
    100,
  );
  const influence = categoryInfluence(d, 0);
  for (const [place, expectedDelta] of [
    ["p1", 8],
    ["p2", 0],
    [undefined, -8],
  ]) {
    d = recordTransition(d, { ...d, visits: [{ ...d.visits[0], place }] }, 200);
    assert.equal(d.events.at(-1).action, "bonus");
    assert.equal(d.events.at(-1).delta, expectedDelta);
    assert.deepEqual(categoryInfluence(d, 0), influence);
  }
  assert.equal(total(d), 40);
  assert.equal(d.events.filter((e) => e.action === "realization").length, 1);
});
