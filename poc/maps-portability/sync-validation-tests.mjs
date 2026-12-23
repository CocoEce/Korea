import test from "node:test";
import assert from "node:assert/strict";
import { parseCollection } from "./analyze.mjs";
import {
  selectedSnapshot,
  applyCompleteSnapshot,
  weakCultureUnits,
} from "./sync-validation.mjs";
const list = (name, rows) =>
  parseCollection(
    "Saved/" + name + ".csv",
    "Title,Note,URL\n" +
      rows
        .map(
          ([cid, title = "Fictif", note = ""]) =>
            `${title},${note},https://www.google.com/maps?cid=${cid}`,
        )
        .join("\n"),
  );
const proof = (generation) => ({
  id: "fixture-" + generation,
  generation,
  archiveState: "COMPLETE",
  allArchivesDownloaded: true,
  crcVerified: true,
  allCSVsParsed: true,
  selectionCovered: true,
  oauthOK: true,
  noNetworkError: true,
});
test("Multi-listes : +10 par CID unique, pas de nouveau crédit au rejeu", () => {
  const snapshot = selectedSnapshot(
    [list("A", [[1], [1], [2]]), list("B", [[2], [3]])],
    ["A", "B"],
  );
  assert.equal(snapshot.places.length, 3);
  assert.equal(snapshot.duplicates, 2);
  const a = applyCompleteSnapshot(null, snapshot, proof(1));
  assert.equal(a.balance, 30);
  assert.equal(a.delta, 30);
  const again = applyCompleteSnapshot(a.state, snapshot, proof(1));
  assert.equal(again.delta, 0);
  assert.deepEqual(again.state, a.state);
  assert.equal(applyCompleteSnapshot(a.state, snapshot, proof(2)).delta, 0);
});
test("Retrait d'une seule liste sans perte ; disparition globale -10 ; retour +10 sans cumul", () => {
  const project = (a, b) =>
    selectedSnapshot([list("A", a), list("B", b)], ["A", "B"]);
  let r = applyCompleteSnapshot(null, project([[1]], [[1]]), proof(1));
  r.state.places[0].local = {
    rating: 17,
    memoryIds: ["souvenir-fictif"],
    note: "Personnel",
  };
  r = applyCompleteSnapshot(r.state, project([], [[1]]), proof(2));
  assert.equal(r.delta, 0);
  r = applyCompleteSnapshot(r.state, project([], []), proof(3));
  assert.equal(r.delta, -10);
  assert.equal(r.balance, 0);
  r = applyCompleteSnapshot(
    r.state,
    project([[1, "Renommé", "Nouvelle note Maps"]], []),
    proof(4),
  );
  assert.equal(r.delta, 10);
  assert.equal(r.balance, 10);
  assert.equal(r.events[0].reason, "maps_readd");
  assert.deepEqual(r.state.places[0].local, {
    rating: 17,
    memoryIds: ["souvenir-fictif"],
    note: "Personnel",
  });
});
test("Export incomplet, CRC, OAuth ou réseau défaillants : aucune mutation ni perte XP", () => {
  const initial = selectedSnapshot([list("A", [[1]])], ["A"]);
  const r = applyCompleteSnapshot(null, initial, proof(1)),
    before = JSON.stringify(r.state);
  const empty = selectedSnapshot([list("A", [])], ["A"]);
  for (const field of [
    "allArchivesDownloaded",
    "crcVerified",
    "allCSVsParsed",
    "selectionCovered",
    "oauthOK",
    "noNetworkError",
  ]) {
    assert.throws(
      () =>
        applyCompleteSnapshot(r.state, empty, { ...proof(2), [field]: false }),
      /INCOMPLETE/,
    );
    assert.equal(JSON.stringify(r.state), before);
  }
  assert.throws(
    () =>
      applyCompleteSnapshot(r.state, empty, {
        ...proof(2),
        archiveState: "IN_PROGRESS",
      }),
    /INCOMPLETE/,
  );
});
test("Liste manquante ou identifiant faible : aucune inférence de suppression", () => {
  assert.throws(
    () => selectedSnapshot([list("A", [[1]])], ["A", "B"]),
    /MISSING/,
  );
  const weak = parseCollection(
    "Saved/A.csv",
    "Title,URL\nFictif,https://maps.app.goo.gl/fictif\n",
  );
  assert.throws(() => selectedSnapshot([weak], ["A"]), /STRONG_SOURCE_ID/);
});
test("Modification du titre/note sans nouveau lieu ; import tardif ou reçu altéré refusé", () => {
  const a = selectedSnapshot([list("A", [[1, "Avant", "Note A"]])], ["A"]);
  const b = selectedSnapshot([list("A", [[1, "Après", "Note B"]])], ["A"]);
  const first = applyCompleteSnapshot(null, a, proof(1));
  const next = applyCompleteSnapshot(first.state, b, proof(2));
  assert.equal(next.delta, 0);
  assert.equal(next.balance, 10);
  assert.deepEqual(next.state.places[0].names, ["Après"]);
  assert.throws(
    () => applyCompleteSnapshot(next.state, b, { ...proof(1), id: "stale" }),
    /STALE/,
  );
  assert.throws(
    () => applyCompleteSnapshot(first.state, b, proof(1)),
    /CONFLICT/,
  );
});
test("Influence Culture proposée : poids faible et plafond comparatif de 10 %, sans toucher aux avatars", () => {
  const geo = weakCultureUnits(10000, 20);
  assert.ok(geo / (20 + geo) <= 0.10000000001);
  assert.equal(weakCultureUnits(8, 20), 0.4);
  assert.equal(weakCultureUnits(8, 0), 0);
});
