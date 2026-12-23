import { MapsSnapshot, gnoufList, type MapsImport } from "./maps-model.ts";
import { Place, type Data } from "./model.ts";
import { placeFromURL } from "../shared/maps-csv.mjs";

export const MAPS_XP = 10;
export function mapsURL(raw: string) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    ![
      "google.com",
      "www.google.com",
      "maps.google.com",
      "maps.app.goo.gl",
      "www.google.fr",
      "maps.google.fr",
      "www.google.co.kr",
      "maps.google.co.kr",
      "www.google.co.uk",
      "maps.google.co.uk",
    ].includes(u.hostname)
  )
    throw Error("Lien Google Maps non reconnu");
  if (!u.hostname.startsWith("maps.") && !u.pathname.startsWith("/maps"))
    throw Error("Lien Google Maps non reconnu");
  return u.href;
}
const aliases = (p: MapsImport["lists"][number]["items"][number]) => [
  ...(p.cid ? ["cid:" + BigInt(p.cid).toString()] : []),
  ...(p.placeId ? ["place:" + p.placeId] : []),
];
export async function snapshotFingerprint(snapshot: MapsImport) {
  const text = JSON.stringify(
    snapshot.lists
      .map((l) => ({
        id: l.id,
        sourceName: l.sourceName,
        items: l.items
          .map((p) => ({
            aliases: aliases(p).sort(),
            name: p.name,
            url: mapsURL(p.url),
            sourceNote: p.sourceNote,
            coordinates: p.coordinates,
          }))
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Pure state change. The existing commit queue records the XP transition. */
export function applyMapsSnapshot(
  current: Data,
  input: unknown,
  fingerprint: string,
  options: { migrateManual?: boolean; rebind?:boolean } = {},
): Data {
  const snapshot = MapsSnapshot.parse(input);
  if(snapshot.origin==="google-export" && current.maps.connectionId && snapshot.connectionId!==current.maps.connectionId && !options.rebind)throw Error("Connexion Google différente : confirme le changement avant d’importer");
  if (!/^[\da-f]{64}$/.test(fingerprint)) throw Error("Empreinte invalide");
  const oldReceipt = current.maps.receipts.find((r) => r.id === snapshot.id);
  if (oldReceipt) {
    if (oldReceipt.fingerprint !== fingerprint)
      throw Error("Résultat déjà reçu avec un contenu différent");
    return current;
  }
  if (
    snapshot.generation <= current.maps.generation ||
    (current.maps.lastSuccessAt ?? 0) > snapshot.at
  )
    throw Error("Cet export est plus ancien que le dernier import");
  if (snapshot.origin === "google-export" && !snapshot.complete)
    throw Error("Export incomplet : données conservées");
  const manualCredits = current.places.some(
    (p) =>
      p.source !== "google-maps" &&
      p.deletedAt === undefined &&
      (p.geoXP ?? 0) > 0,
  );
  if (manualCredits && !options.migrateManual)
    throw Error(
      "Le carnet manuel nécessite une migration des XP avant l’import Google Maps",
    );
  if (
    manualCredits &&
    (!snapshot.complete || snapshot.origin !== "google-export")
  )
    throw Error(
      "La migration du carnet nécessite un export Google complet ; les données sont conservées",
    );
  const configured = current.maps.lists.length
    ? current.maps.lists
    : [gnoufList()];
  const connected = configured.filter((l) => l.connected);
  if (
    new Set(snapshot.lists.map((l) => l.id)).size !== snapshot.lists.length ||
    snapshot.lists.some(
      (l) =>
        !connected.some((c) => c.id === l.id && c.sourceName === l.sourceName),
    )
  )
    throw Error("La sélection de listes a changé. Vérifie la correspondance.");
  const canRemove = snapshot.complete && snapshot.origin === "google-export";
  if (
    canRemove &&
    connected.some((l) => !snapshot.lists.some((s) => s.id === l.id))
  )
    throw Error("Une liste connectée manque : aucun retrait appliqué");

  type Group = {
    aliases: Set<string>;
    lists: Set<string>;
    item: MapsImport["lists"][number]["items"][number];
  };
  const groups = new Set<Group>(),
    byAlias = new Map<string, Group>();
  let rows = 0;
  for (const list of snapshot.lists)
    for (const item of list.items) {
      mapsURL(item.url);
      rows++;
      const keys = aliases(item),
        prior = [
          ...new Set(
            keys.flatMap((k) => (byAlias.has(k) ? [byAlias.get(k)!] : [])),
          ),
        ];
      const group = prior[0] ?? {
        aliases: new Set<string>(),
        lists: new Set<string>(),
        item,
      };
      groups.add(group);
      for (const other of prior.slice(1)) {
        other.aliases.forEach((k) => {
          group.aliases.add(k);
          byAlias.set(k, group);
        });
        other.lists.forEach((k) => group.lists.add(k));
        groups.delete(other);
      }
      keys.forEach((k) => {
        group.aliases.add(k);
        byAlias.set(k, group);
      });
      group.lists.add(list.id);
    }
  const d = structuredClone(current);
  if(snapshot.origin==="google-export"&&snapshot.connectionId)d.maps.connectionId=snapshot.connectionId;
  d.maps.lists = configured;
  if (manualCredits)
    for (const p of d.places) if (p.source !== "google-maps") p.geoXP = 0;
  let added = 0,
    removed = 0;
  const seen = new Set<string>();
  for (const group of groups) {
    const matches = d.maps.records.filter((r) =>
      r.aliases.some((a) => group.aliases.has(a)),
    );
    if (matches.length > 1)
      throw Error("Identité ambiguë : rapprochement manuel nécessaire");
    let record = matches[0];
    let p = record ? d.places.find((p) => p.id === record.place) : undefined;
    if (record && (!p || p.source !== "google-maps"))
      throw Error("Correspondance locale incohérente");
    const linkedManual = !p
      ? d.places.filter(
          (p) =>
            p.source !== "google-maps" &&
            p.google &&
            placeFromURL(p.google)?.aliases.some((a) => group.aliases.has(a)),
        )
      : [];
    if (linkedManual.length > 1)
      throw Error(
        "Plusieurs fiches manuelles correspondent : rapprochement nécessaire",
      );
    if (linkedManual.length) {
      if (!options.migrateManual)
        throw Error(
          "Cette fiche manuelle nécessite une migration avant le crédit Maps",
        );
      p = linkedManual[0];
      p.source = "google-maps";
    }
    const next =
      p ??
      Place.parse({
        id: "maps-" + crypto.randomUUID(),
        name: group.item.name,
        kind: "address",
        source: "google-maps",
        google: group.item.url,
        country: "",
      });
    if (!p) d.places.push(next);
    if (next.lat === null && group.item.coordinates) {
      next.lat = group.item.coordinates.lat;
      next.lng = group.item.coordinates.lng;
    }
    if (!record) {
      record = {
        place: next.id,
        aliases: [],
        lists: [],
        firstSeen: snapshot.at,
        lastSeen: snapshot.at,
        sourceName: group.item.name,
        sourceURL: group.item.url,
        sourceNote: group.item.sourceNote,
      };
      d.maps.records.push(record);
    }
    if (!p || next.deletedAt !== undefined || !record.lists.length) added++;
    if (next.name === record.sourceName) next.name = group.item.name;
    if (next.google === record.sourceURL) next.google = group.item.url;
    record.aliases = [...new Set([...record.aliases, ...group.aliases])];
    record.lists = canRemove
      ? [...group.lists]
      : [...new Set([...record.lists, ...group.lists])];
    record.lastSeen = snapshot.at;
    delete record.removedAt;
    record.sourceName = group.item.name;
    record.sourceURL = group.item.url;
    record.sourceNote = group.item.sourceNote;
    next.discoveredAt ??= snapshot.at;
    delete next.deletedAt;
    next.geoXP = record.lists.some((id) =>
      configured.some((l) => l.id === id && l.connected && l.eligible),
    )
      ? MAPS_XP
      : 0;
    seen.add(next.id);
  }
  if (canRemove)
    for (const record of d.maps.records)
      if (!seen.has(record.place) && record.lists.length) {
        const p = d.places.find((p) => p.id === record.place)!;
        record.lists = [];
        record.removedAt = snapshot.at;
        p.deletedAt = snapshot.at;
        p.geoXP = 0;
        removed++;
      }
  const unique = d.maps.records.filter((r) =>
    r.lists.some((id) => connected.some((l) => l.id === id)),
  ).length;
  d.maps.generation = snapshot.generation;
  d.maps.lastSuccessAt = snapshot.at;
  if (snapshot.nextAllowedAt !== undefined)
    d.maps.nextAllowedAt = snapshot.nextAllowedAt;
  d.maps.lastCounts = {
    added,
    removed,
    unique,
    duplicates: rows - groups.size,
  };
  d.maps.receipts.push({
    id: snapshot.id,
    fingerprint,
    at: snapshot.at,
    generation: snapshot.generation,
  });
  return d;
}
