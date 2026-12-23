import { digest } from "./analyze.mjs";

// Banc local de validation des décisions ; aucune importation du modèle Gnouf.
export const MAPS_POINTS = 10;
export function selectedSnapshot(collections, selectedNames) {
  if (
    !selectedNames.length ||
    new Set(selectedNames).size !== selectedNames.length
  )
    throw new Error("SELECTION_INVALID");
  selectedNames = [...selectedNames].sort();
  const places = new Map();
  let rows = 0;
  for (const name of selectedNames) {
    const matches = collections.filter((c) => c.name === name);
    if (matches.length !== 1)
      throw new Error("SELECTED_LIST_MISSING_OR_AMBIGUOUS");
    const list = matches[0];
    if (list.empty) throw new Error("ROW_WITHOUT_URL_REQUIRES_REVIEW");
    for (const p of list.records) {
      // Le POC réel dispose de CID pour chaque lieu ; aucune fusion par nom.
      if (!p.cid || !/^\d+$/.test(p.cid))
        throw new Error("STRONG_SOURCE_ID_REQUIRED");
      const key = "cid:" + BigInt(p.cid).toString();
      const existing = places.get(key) ?? {
        key,
        cid: p.cid,
        names: [],
        urls: [],
        lists: [],
        sourceNotes: [],
      };
      if (!existing.names.includes(p.name)) existing.names.push(p.name);
      if (!existing.urls.includes(p.url)) existing.urls.push(p.url);
      if (!existing.lists.includes(name)) existing.lists.push(name);
      if (p.note && !existing.sourceNotes.includes(p.note))
        existing.sourceNotes.push(p.note);
      places.set(key, existing);
      rows++;
    }
  }
  const entries = [...places.values()].sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  return {
    selectedNames: [...selectedNames],
    places: entries,
    rows,
    duplicates: rows - entries.length,
    fingerprint: digest(JSON.stringify({ selectedNames, places: entries })),
  };
}

export function applyCompleteSnapshot(previous, snapshot, proof) {
  const checks = [
    "allArchivesDownloaded",
    "crcVerified",
    "allCSVsParsed",
    "selectionCovered",
    "oauthOK",
    "noNetworkError",
  ];
  if (
    proof.archiveState !== "COMPLETE" ||
    checks.some((key) => proof[key] !== true)
  )
    throw new Error("INCOMPLETE_SYNC_NO_XP_CHANGE");
  if (!proof.id || !Number.isInteger(proof.generation) || proof.generation < 1)
    throw new Error("RECEIPT_INVALID");
  const receipt = previous?.receipts?.find((r) => r.id === proof.id);
  if (receipt) {
    if (receipt.fingerprint !== snapshot.fingerprint)
      throw new Error("RECEIPT_CONTENT_CONFLICT");
    return {
      state: structuredClone(previous),
      delta: 0,
      events: [],
      replay: true,
    };
  }
  if (previous && proof.generation <= previous.generation)
    throw new Error("STALE_SNAPSHOT");
  if (
    previous &&
    JSON.stringify(previous.selectedNames) !==
      JSON.stringify(snapshot.selectedNames)
  )
    throw new Error("SELECTION_CHANGE_REQUIRES_FRESH_BASELINE_REVIEW");
  const state = structuredClone(
    previous ?? {
      generation: 0,
      places: [],
      events: [],
      receipts: [],
      selectedNames: snapshot.selectedNames,
    },
  );
  const desired = new Map(snapshot.places.map((p) => [p.key, p]));
  const keys = [
    ...new Set([...state.places.map((p) => p.key), ...desired.keys()]),
  ].sort();
  const added = [];
  state.places = keys.map((key) => {
    const old = state.places.find((p) => p.key === key);
    const next = desired.get(key),
      active = !!next;
    const delta = MAPS_POINTS * (+active - +(old?.active ?? false));
    if (delta)
      added.push({
        id: "maps-" + digest(proof.id + "|" + key + "|" + delta),
        receipt: proof.id,
        key,
        delta,
        reason: delta < 0 ? "maps_remove" : old ? "maps_readd" : "maps_add",
        simulation: true,
      });
    return {
      ...old,
      ...(next ?? {}),
      key,
      active,
      lists: next?.lists ?? [],
      lastKnownLists: next?.lists ?? old?.lastKnownLists ?? old?.lists ?? [],
      local: structuredClone(
        old?.local ?? { rating: null, memoryIds: [], note: "" },
      ),
    };
  });
  state.events.push(...added);
  state.generation = proof.generation;
  state.receipts.push({ id: proof.id, fingerprint: snapshot.fingerprint });
  const balance = state.places.filter((p) => p.active).length * MAPS_POINTS;
  if (state.events.reduce((sum, e) => sum + e.delta, 0) !== balance)
    throw new Error("VALIDATION_BALANCE_MISMATCH");
  return {
    state,
    delta: added.reduce((sum, e) => sum + e.delta, 0),
    events: added,
    replay: false,
    balance,
  };
}

export function weakCultureUnits(
  activePlaces,
  questUnits,
  { weight = 0.05, maxShare = 0.1 } = {},
) {
  if (questUnits <= 0) return 0;
  return Math.min(
    activePlaces * weight,
    (questUnits * maxShare) / (1 - maxShare),
  );
}
