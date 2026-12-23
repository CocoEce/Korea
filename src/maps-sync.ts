import {
  MapsSnapshot,
  type MapsImport,
  type MapsImportItem,
  type MapsListIdType,
} from "./maps-model.ts";
import type { Data } from "./model.ts";

const ALLOWED_HOSTS = new Set([
  "google.com",
  "www.google.com",
  "maps.google.com",
  "maps.app.goo.gl",
  "goo.gl",
  "www.google.fr",
  "maps.google.fr",
  "www.google.co.kr",
  "maps.google.co.kr",
  "www.google.co.uk",
  "maps.google.co.uk",
]);

export function mapsURL(raw: string): string {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    !ALLOWED_HOSTS.has(u.hostname)
  ) {
    throw Error("Lien Google Maps non reconnu");
  }
  const short = u.hostname === "maps.app.goo.gl" || u.hostname === "goo.gl";
  if (!short && !u.hostname.startsWith("maps.") && !u.pathname.startsWith("/maps")) {
    throw Error("Lien Google Maps non reconnu");
  }
  return u.href;
}

function itemAliases(item: MapsImportItem): string[] {
  const list: string[] = [];
  if (item.placeId) list.push("place:" + item.placeId);
  if (item.cid) list.push("cid:" + BigInt(item.cid).toString());
  const url = mapsURL(item.canonicalUrl ?? item.url);
  list.push("url:" + url);
  return [...new Set(list)];
}

export async function snapshotFingerprint(snapshot: MapsImport): Promise<string> {
  const text = JSON.stringify(
    snapshot.lists
      .map((l) => ({
        id: l.id,
        sourceName: l.sourceName,
        items: l.items
          .map((p) => ({
            aliases: itemAliases(p).sort(),
            name: p.name,
            url: mapsURL(p.url),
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

/**
 * Fusion pure et idempotente des listes Google Maps (« Gnouf » et « Gnouf à faire »).
 * Ne modifie jamais les XP, quêtes, souvenirs ou lieux manuels existants.
 */
export function applyMapsSnapshot(
  current: Data,
  input: unknown,
  fingerprint: string,
): Data {
  const snapshot = MapsSnapshot.parse(input);
  if (!/^[\da-f]{64}$/.test(fingerprint)) throw Error("Empreinte invalide");

  const oldReceipt = current.maps.receipts.find((r) => r.id === snapshot.id);
  if (oldReceipt) {
    if (oldReceipt.fingerprint !== fingerprint) {
      throw Error("Résultat déjà reçu avec un contenu différent");
    }
    return current;
  }

  if (snapshot.origin === "google-export" && !snapshot.complete) {
    throw Error("Export incomplet : lieux conservés");
  }

  type Group = {
    aliases: Set<string>;
    lists: Set<MapsListIdType>;
    item: MapsImportItem;
  };
  const groups = new Set<Group>();
  const byAlias = new Map<string, Group>();
  let rows = 0;

  for (const list of snapshot.lists) {
    for (const item of list.items) {
      mapsURL(item.url);
      rows++;
      const keys = itemAliases(item);
      const prior = [
        ...new Set(
          keys.flatMap((k) => (byAlias.has(k) ? [byAlias.get(k)!] : [])),
        ),
      ];
      const group: Group = prior[0] ?? {
        aliases: new Set<string>(),
        lists: new Set<MapsListIdType>(),
        item,
      };
      if (!group.item.coordinates && item.coordinates) {
        group.item = { ...group.item, coordinates: item.coordinates };
      }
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
  }

  const d = structuredClone(current);
  if (snapshot.origin === "google-export" && snapshot.connectionId) {
    d.maps.connectionId = snapshot.connectionId;
  }

  let added = 0;
  let updated = 0;
  const importedListIds = new Set<MapsListIdType>(
    snapshot.lists.map((l) => l.id),
  );
  const canReplaceMembership =
    snapshot.complete && snapshot.origin === "google-export";
  const seenIds = new Set<string>();

  for (const group of groups) {
    const matches = d.maps.places.filter((p) =>
      p.aliases.some((a) => group.aliases.has(a)),
    );
    let record = matches[0];
    // Si deux enregistrements locaux correspondent au même lieu (ex: URL puis CID), on les fusionne sans doublon.
    if (matches.length > 1) {
      const mergedAliases = new Set(record.aliases);
      const mergedLists = new Set<MapsListIdType>(record.lists);
      for (const extra of matches.slice(1)) {
        extra.aliases.forEach((a) => mergedAliases.add(a));
        extra.lists.forEach((l) => mergedLists.add(l));
        if (record.lat === null && extra.lat !== null && extra.lng !== null) {
          record.lat = extra.lat;
          record.lng = extra.lng;
        }
        record.firstSeen = Math.min(record.firstSeen, extra.firstSeen);
      }
      record.aliases = [...mergedAliases];
      record.lists = [...mergedLists];
      const extraIds = new Set(matches.slice(1).map((m) => m.id));
      d.maps.places = d.maps.places.filter((p) => !extraIds.has(p.id));
    }

    if (!record) {
      record = {
        id: "maps-" + crypto.randomUUID(),
        name: group.item.name,
        url: mapsURL(group.item.url),
        aliases: [...group.aliases],
        lists: [...group.lists],
        lat: group.item.coordinates?.lat ?? null,
        lng: group.item.coordinates?.lng ?? null,
        firstSeen: snapshot.at,
        lastSeen: snapshot.at,
      };
      d.maps.places.push(record);
      added++;
    } else {
      updated++;
      record.name = group.item.name;
      record.url = mapsURL(group.item.url);
      record.aliases = [...new Set([...record.aliases, ...group.aliases])];
      if (group.item.coordinates) {
        record.lat = group.item.coordinates.lat;
        record.lng = group.item.coordinates.lng;
      }
      if (canReplaceMembership) {
        const preservedOtherLists = record.lists.filter(
          (l) => !importedListIds.has(l),
        );
        record.lists = [
          ...new Set([...preservedOtherLists, ...group.lists]),
        ];
      } else {
        record.lists = [...new Set([...record.lists, ...group.lists])];
      }
      record.lastSeen = snapshot.at;
    }
    seenIds.add(record.id);
  }

  // Sur export complet Google uniquement, retirer l'appartenance aux listes synchronisées pour les lieux absents
  // tout en conservant les lieux présents dans une autre liste non synchronisée.
  if (canReplaceMembership) {
    for (const record of d.maps.places) {
      if (!seenIds.has(record.id)) {
        record.lists = record.lists.filter((l) => !importedListIds.has(l));
      }
    }
  }

  const byList: Record<string, number> = {};
  for (const record of d.maps.places) {
    for (const listId of record.lists) {
      byList[listId] = (byList[listId] ?? 0) + 1;
    }
  }

  d.maps.generation = Math.max(d.maps.generation, snapshot.generation);
  d.maps.lastSuccessAt = snapshot.at;
  if (snapshot.nextAllowedAt !== undefined) {
    d.maps.nextAllowedAt = snapshot.nextAllowedAt;
  }
  d.maps.lastCounts = {
    added,
    updated,
    unique: d.maps.places.filter((p) => p.lists.length > 0).length,
    duplicates: Math.max(0, rows - groups.size),
    byList,
  };
  d.maps.receipts.push({
    id: snapshot.id,
    fingerprint,
    at: snapshot.at,
    generation: snapshot.generation,
  });
  return d;
}
