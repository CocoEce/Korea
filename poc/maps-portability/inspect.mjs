import { digest } from "./analyze.mjs";

// Vue pure : ouvrir une liste ne constitue jamais une synchronisation.
export function describeCollection(collection, previous = null, ledger = null) {
  const parent = new Map();
  const root = (alias) => {
    if (!parent.has(alias)) parent.set(alias, alias);
    if (parent.get(alias) !== alias) parent.set(alias, root(parent.get(alias)));
    return parent.get(alias);
  };
  const join = (aliases) => {
    for (const alias of aliases.slice(1))
      parent.set(root(alias), root(aliases[0]));
  };
  const identities = ledger?.identities ?? [];
  for (const record of [
    ...identities,
    ...collection.records,
    ...(previous?.records ?? []),
  ])
    join(record.aliases);
  const groups = new Map();
  for (const [source, records] of [
    ["current", collection.records],
    ["previous", previous?.records ?? []],
  ]) {
    for (const record of records) {
      const key = root(record.aliases[0]);
      if (!groups.has(key)) groups.set(key, { current: [], previous: [] });
      groups.get(key)[source].push(record);
    }
  }
  const places = [...groups.entries()].map(([group, rows]) => {
    const records = rows.current.length ? rows.current : rows.previous;
    const first = records[0];
    const matched = identities.filter((p) =>
      p.aliases.some((a) => root(a) === group),
    );
    const events = (ledger?.events ?? []).filter((e) =>
      matched.some((p) => p.key === e.place),
    );
    const coordinate = records.find(
      (p) =>
        typeof p.lat === "number" &&
        typeof p.lng === "number" &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lng) <= 180,
    );
    const removed = rows.current.length === 0;
    const strong = records.some((p) => p.strong);
    const credited = events.reduce((n, e) => n + e.delta, 0);
    const notes = [
      ...new Set(records.map((p) => p.note).filter((v) => v?.trim())),
    ];
    const comments = [
      ...new Set(records.map((p) => p.comment).filter((v) => v?.trim())),
    ];
    const ids = [
      ...new Map(
        records
          .flatMap((p) => [
            ...(p.cid ? [{ type: "CID Google", value: p.cid }] : []),
            ...(p.placeId
              ? [{ type: "Place ID Google", value: p.placeId }]
              : []),
            ...(p.exportedId && p.exportedId !== p.placeId
              ? [{ type: "Identifiant CSV", value: p.exportedId }]
              : []),
          ])
          .map((id) => [id.type + ":" + id.value, id]),
      ).values(),
    ];
    return {
      key:
        matched[0]?.key ??
        digest(
          first.aliases.find((a) => !a.startsWith("url:")) ?? first.aliases[0],
        ),
      name: records.find((p) => p.name?.trim())?.name ?? "Sans nom dans le CSV",
      url: first.url,
      ids,
      notes,
      comments,
      lat: coordinate?.lat ?? null,
      lng: coordinate?.lng ?? null,
      coordinateSource: coordinate?.coordinateSource ?? null,
      hasViewportOnly: !coordinate && records.some((p) => p.viewport),
      status: removed ? "removed" : rows.previous.length ? "known" : "new",
      occurrences: records.length,
      rawRows: records.map((p) => p.rawValues ?? []),
      rawColumns: removed ? previous.columns : collection.columns,
      xp: {
        simulationOnly: true,
        real: 0,
        credited,
        potential: !removed && strong && !events.length ? 5 : 0,
        eligible: strong,
        identityConflict: events.length > 1,
      },
    };
  });
  const positioned = places.filter(
    (p) => p.lat !== null && p.lng !== null,
  ).length;
  return {
    id: collection.id,
    name: collection.name,
    columns: collection.columns,
    fields: collection.fields,
    description: collection.description,
    hasPreviousSnapshot: previous !== null,
    simulationOnly: true,
    summary: {
      current: places.filter((p) => p.status !== "removed").length,
      new: places.filter((p) => p.status === "new").length,
      known: places.filter((p) => p.status === "known").length,
      removed: places.filter((p) => p.status === "removed").length,
      rows: collection.records.length,
      duplicates:
        collection.records.length -
        places.filter((p) => p.status !== "removed").length,
      excludedNonMaps: collection.nonMap,
      emptyURL: collection.empty,
      positioned,
      unpositionable: places.length - positioned,
      coordinateCoverage: "current-and-removed",
    },
    places,
  };
}
