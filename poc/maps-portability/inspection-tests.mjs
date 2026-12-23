import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import { parseCollection, simulateSync } from "./analyze.mjs";
import { describeCollection } from "./inspect.mjs";
import { Runtime } from "./runtime.mjs";

test("CSV : notes et commentaires distincts, champs bruts et coordonnées explicites seulement", () => {
  const c = parseCollection(
    "Saved/Test.csv",
    'Title,Note,URL,Comment,Latitude,Longitude,Extra\nTest,"Note\nprivée",https://www.google.com/maps?cid=1,Commentaire,0,0,original\nSans GPS,,"https://www.google.com/maps/@37,127,15z?cid=2",Seulement un commentaire,,,\nInvalide,,https://www.google.com/maps?cid=3,,91,127,\n',
  );
  assert.equal(c.records[0].note, "Note\nprivée");
  assert.equal(c.records[0].comment, "Commentaire");
  assert.equal(c.records[0].rawValues[6], "original");
  assert.equal(c.records[0].coordinateSource, "csv");
  assert.deepEqual([c.records[0].lat, c.records[0].lng], [0, 0]);
  assert.equal(c.records[1].lat, null);
  assert.equal(c.records[1].note, "");
  assert.equal(c.records[2].lat, null);
  assert.equal(c.fields.find((f) => f.name === "Note").populated, 1);
  assert.equal(c.fields.find((f) => f.name === "Extra").total, 3);
  assert.deepEqual(c.fields.find((f) => f.name === "Note").examples, [
    "Note\nprivée",
  ]);
});

test("Diff de deux exports : nouveaux, connus et supprimés, notes conservées et XP exclusivement simulés", () => {
  const old = parseCollection(
    "Saved/Test.csv",
    "Title,Note,URL\nConnu,ancienne,https://www.google.com/maps?cid=1\nRetiré,note du lieu retiré,https://www.google.com/maps/data=!3d37!4d127?cid=2\n",
  );
  const current = parseCollection(
    "Saved/Test.csv",
    "Title,Note,URL\nConnu,note modifiée,https://www.google.com/maps?cid=1\nNouveau,,https://www.google.com/maps?cid=3\nDoublon,,https://www.google.com/maps?cid=3\nLien faible,,https://maps.app.goo.gl/fixture\n",
  );
  const ledger = simulateSync(null, old, 1).state;
  const before = JSON.stringify({ old, current, ledger });
  const view = describeCollection(current, old, ledger);
  assert.deepEqual(
    view.places.map((p) => p.status),
    ["known", "new", "new", "removed"],
  );
  assert.equal(view.summary.duplicates, 1);
  assert.equal(view.summary.unpositionable, 3);
  assert.equal(view.places[0].xp.credited, 5);
  assert.equal(view.places[0].xp.potential, 0);
  assert.equal(view.places[1].xp.potential, 5);
  assert.equal(view.places[2].xp.potential, 0);
  assert.deepEqual(view.places[3].notes, ["note du lieu retiré"]);
  assert.equal(view.places[3].xp.credited, 5);
  assert.equal(view.places[3].xp.potential, 0);
  assert.equal(
    view.places.every((p) => p.xp.real === 0),
    true,
  );
  assert.deepEqual(describeCollection(current, old, ledger), view);
  assert.equal(JSON.stringify({ old, current, ledger }), before);
});

test("Premier export : le statut reste nouveau à chaque consultation ; les variantes CID sont reconnues entre exports", () => {
  const old = parseCollection(
    "Saved/Test.csv",
    "Title,URL\nAvant,https://www.google.com/maps/data=!1s0x123:0x2a\n",
  );
  const current = parseCollection(
    "Saved/Test.csv",
    "Title,URL\nAprès,https://www.google.com/maps?cid=42\n",
  );
  const ledger = simulateSync(null, current, 1).state;
  const first = describeCollection(current, null, ledger);
  assert.equal(first.hasPreviousSnapshot, false);
  assert.equal(first.places[0].status, "new");
  assert.equal(first.places[0].xp.credited, 5);
  assert.equal(
    describeCollection(current, old, ledger).places[0].status,
    "known",
  );
});

test("Archives locales : migration des CSV et comparaison avec l'export précédent sans API ni modification du registre XP", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gnouf-inspect-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const r = new Runtime(root);
  r.api = async () => {
    throw new Error("Aucun appel API autorisé pendant la consultation");
  };
  const previous = parseCollection(
    "Saved/Test.csv",
    "Title,Note,URL\nRetiré,note privée,https://www.google.com/maps?cid=1\n",
  );
  const currentCSV =
    "Title,Note,URL\nNouveau,nouvelle note,https://www.google.com/maps?cid=2\n";
  const current = parseCollection("Saved/Test.csv", currentCSV);
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await zip.add("Saved/Test.csv", new TextReader(currentCSV));
  const archive = await zip.close();
  await fs.writeFile(path.join(root, "local.zip"), archive);
  await r.write("collections-1.json", [previous]);
  await r.write("collections-2.json", [{ ...current, schemaVersion: 1 }]);
  const ledger = simulateSync(null, previous, 1).state;
  await r.write("simulation.json", ledger);
  r.state = {
    runs: [
      { startedAt: 1, archives: [], summary: [{ id: current.id }] },
      { startedAt: 2, archives: ["local.zip"], summary: [{ id: current.id }] },
    ],
  };
  const stateBefore = JSON.stringify(r.state);
  const view = await r.collectionView(current.id);
  assert.equal(view.hasPreviousSnapshot, true);
  assert.equal(view.snapshot.previousAt, 1);
  assert.equal(view.summary.new, 1);
  assert.equal(view.summary.removed, 1);
  assert.equal(view.fields.length, 3);
  assert.deepEqual(await r.collectionView(current.id), view);
  assert.deepEqual(await r.read("simulation.json"), ledger);
  assert.equal(JSON.stringify(r.state), stateBefore);
  assert.deepEqual(
    await fs.readFile(path.join(root, "local.zip")),
    Buffer.from(archive),
  );
});
