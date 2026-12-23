import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import { Runtime } from "./runtime.mjs";
import { parseCollection } from "./analyze.mjs";
import { selectedSnapshot, applyCompleteSnapshot } from "./sync-validation.mjs";
const csv = (ids) =>
  "Title,URL\n" +
  ids
    .map((id) => `Fictif ${id},https://www.google.com/maps?cid=${id}`)
    .join("\n");
async function setup(t, withB = true) {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "gnouf-export-validation-"),
  );
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const r = new Runtime(root),
    filename = "export-2-1.zip";
  const initial = selectedSnapshot(
    [
      parseCollection("Saved/A.csv", csv([1])),
      parseCollection("Saved/B.csv", csv([1])),
    ],
    ["A", "B"],
  );
  const baseline = applyCompleteSnapshot(null, initial, {
    id: "first",
    generation: 1,
    archiveState: "COMPLETE",
    allArchivesDownloaded: true,
    crcVerified: true,
    allCSVsParsed: true,
    selectionCovered: true,
    oauthOK: true,
    noNetworkError: true,
  });
  await r.write("sync-validation-baseline.json", {
    state: baseline.state,
    balance: baseline.balance,
  });
  await r.write("simulation.json", { sentinel: "Existing POC XP unchanged" });
  await fs.writeFile(
    path.join(root, "initial.zip"),
    "Original archive preserved",
  );
  const z = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await z.add("Saved/A.csv", new TextReader(csv([])));
  if (withB) await z.add("Saved/B.csv", new TextReader(csv([1, 2])));
  await z.add("Saved/Unselected.csv", new TextReader(csv([999])));
  await fs.writeFile(path.join(root, filename), await z.close());
  const run = {
    startedAt: 2,
    archives: [filename],
    phase: "COMPLETE",
    validationOnly: true,
    validationSelectionNames: ["A", "B"],
  };
  r.state = { runs: [run] };
  return { r, root, run, filename };
}
test("La nouvelle liste cible est conservée sans modifier la comparaison historique", async (t) => {
  const { r, run } = await setup(t);
  r.config = { listName: "Unselected" };
  await r.analyze(run);
  assert.deepEqual(run.summary.map((c) => c.name), ["A", "B", "Unselected"]);
  const report = await r.read("sync-validation-result-private.json");
  assert.deepEqual(report.selectedNames, ["A", "B"]);
  assert.equal(report.afterUnique, 2);
  assert.equal(report.simulatedDelta, 10);
});

test("Second export simulé : seules les listes choisies conservées, ZIP transitoires purgés et XP du POC inchangés", async (t) => {
  const { r, root, run, filename } = await setup(t);
  await r.analyze(run);
  assert.equal(r.state.phase, "VALIDATION_EXPORT_READY");
  assert.deepEqual(
    run.summary.map((c) => c.name),
    ["A", "B"],
  );
  const retained = await fs.readFile(
    path.join(root, "collections-2.json"),
    "utf8",
  );
  assert.equal(retained.includes("Unselected"), false);
  await assert.rejects(fs.access(path.join(root, filename)));
  assert.equal(
    await fs.readFile(path.join(root, "initial.zip"), "utf8"),
    "Original archive preserved",
  );
  assert.deepEqual(await r.read("simulation.json"), {
    sentinel: "Existing POC XP unchanged",
  });
  const report = await r.read("sync-validation-result-private.json");
  assert.equal(report.beforeUnique, 1);
  assert.equal(report.afterUnique, 2);
  assert.equal(report.simulatedDelta, 10);
  assert.equal(report.replayDelta, 0);
});
test("Liste manquante : validation échoue, aucune correction XP et purge des nouveaux ZIP même sur erreur", async (t) => {
  const { r, root, run, filename } = await setup(t, false);
  await assert.rejects(r.analyze(run), /VALIDATION_SELECTED_LIST_MISSING/);
  assert.equal(run.phase, "VALIDATION_FAILED");
  assert.equal(await r.read("sync-validation-result-private.json"), null);
  await assert.rejects(fs.access(path.join(root, filename)));
  assert.deepEqual(await r.read("simulation.json"), {
    sentinel: "Existing POC XP unchanged",
  });
});
test("Aucun export réel anticipé : le plan local garde le délai minimal", async (t) => {
  const { r } = await setup(t);
  await r.write("sync-validation-plan.json", {
    approved: true,
    selectedNames: ["A", "B"],
    notBefore: Date.now() + 100000,
    targetExportNumber: 2,
  });
  r.startExport = async () => {
    throw new Error("Unexpected API operation");
  };
  await assert.rejects(r.startValidationExport(), /COOLDOWN_24_HOURS/);
});
