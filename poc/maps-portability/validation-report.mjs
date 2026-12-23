import { selectedSnapshot, applyCompleteSnapshot } from "./sync-validation.mjs";

export async function writeValidationReport(runtime, run, collections) {
  const baseline = await runtime.read("sync-validation-baseline.json");
  if (!baseline?.state || !run.validationIntegrity)
    throw new Error("VALIDATION_BASELINE_REQUIRED");
  const snapshot = selectedSnapshot(collections, run.validationSelectionNames);
  const receipt = {
    ...run.validationIntegrity,
    id: "validation-" + run.startedAt,
    generation: 2,
  };
  const applied = applyCompleteSnapshot(baseline.state, snapshot, receipt);
  const old = new Map(baseline.state.places.map((p) => [p.key, p]));
  const current = new Map(applied.state.places.map((p) => [p.key, p]));
  const added = applied.state.places.filter(
    (p) => p.active && !old.get(p.key)?.active,
  );
  const removed = baseline.state.places.filter(
    (p) => p.active && !current.get(p.key)?.active,
  );
  const changed = applied.state.places.filter(
    (p) =>
      p.active &&
      old.get(p.key)?.active &&
      JSON.stringify([p.names, p.urls, p.lists, p.sourceNotes]) !==
        JSON.stringify([
          old.get(p.key).names,
          old.get(p.key).urls,
          old.get(p.key).lists,
          old.get(p.key).sourceNotes,
        ]),
  );
  const replay = applyCompleteSnapshot(applied.state, snapshot, receipt);
  if (replay.delta !== 0) throw new Error("VALIDATION_REPLAY_FAILED");
  await runtime.write("sync-validation-result-private.json", {
    generatedAt: new Date().toISOString(),
    realExport: true,
    xpSimulationOnly: true,
    selectedNames: snapshot.selectedNames,
    beforeUnique: baseline.state.places.filter((p) => p.active).length,
    afterUnique: applied.state.places.filter((p) => p.active).length,
    duplicates: snapshot.duplicates,
    beforeSimulatedXP: baseline.balance,
    afterSimulatedXP: applied.balance,
    simulatedDelta: applied.delta,
    added,
    removed,
    changed,
    simulatedEvents: applied.events,
    replayDelta: replay.delta,
    actualObservations: {
      added: added.length,
      removed: removed.length,
      changed: changed.length,
    },
    notDemonstratedIfZeroChanges: [
      "real deletion recovery",
      "real deletion and re-add cycle",
    ],
    retention:
      "Only selected collections persisted; raw new archives deleted after processing",
  });
}
