import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
import { csvRows, placeFromURL } from "../../shared/maps-csv.mjs";

const MAX_ARCHIVE_BYTES = 50 * 1024 ** 2;
const MAX_CSV_BYTES = 12 * 1024 ** 2;

export const TARGET_LISTS = [
  { id: "maps-gnouf", sourceName: "Gnouf" },
  { id: "maps-gnouf-a-faire", sourceName: "Gnouf à faire" },
];

const normalizeKey = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function matchTargetList(filePath) {
  const base = String(filePath ?? "")
    .replaceAll("\\", "/")
    .split("/")
    .at(-1)
    ?.replace(/\.csv$/i, "");
  if (!base) return null;
  const k = normalizeKey(base);
  for (const list of TARGET_LISTS) {
    if (normalizeKey(list.sourceName) === k) return list;
  }
  return null;
}

function safeArchiveURL(raw) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !(
      u.hostname === "storage.googleapis.com" ||
      u.hostname.endsWith(".googleapis.com") ||
      u.hostname.endsWith(".googleusercontent.com") ||
      u.hostname.endsWith(".usercontent.google.com")
    )
  ) {
    throw Error("ARCHIVE_HOST_REJECTED");
  }
  return u;
}

export async function downloadArchive(raw, fetcher = fetch) {
  let url = safeArchiveURL(raw);
  for (let n = 0; n < 6; n++) {
    const r = await fetcher(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(25000),
    });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      url = safeArchiveURL(new URL(r.headers.get("location"), url));
      continue;
    }
    if (!r.ok || !r.body) throw Error("ARCHIVE_DOWNLOAD_FAILED");
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > MAX_ARCHIVE_BYTES) throw Error("ARCHIVE_TOO_LARGE");
      chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks));
  }
  throw Error("ARCHIVE_REDIRECT_LIMIT");
}

export function parseMapsCSV(text) {
  const rows = csvRows(text);
  const h = rows.findIndex(
    (r) =>
      r.some((c) => normalizeKey(c) === "url") &&
      r.some((c) =>
        ["title", "name", "nom", "titre"].includes(normalizeKey(c)),
      ),
  );
  if (h < 0) throw Error("CSV_HEADER_MISSING");
  const headers = rows[h].map(normalizeKey);
  const items = [];

  for (const row of rows.slice(h + 1)) {
    if (!row.some((x) => x.trim())) continue;
    const get = (keys) => {
      const i = headers.findIndex((col) => keys.includes(col));
      return i < 0 ? "" : (row[i] ?? "");
    };
    const name = get(["title", "name", "nom", "titre"]).trim();
    const rawUrl = get(["url"]).trim();
    if (!name || !rawUrl) continue;
    const place = placeFromURL(rawUrl);
    if (!place || name.length > 1000) {
      throw Error("PLACE_IDENTITY_REQUIRES_REVIEW");
    }
    const safeUrl = place.url.startsWith("http://")
      ? "https://" + place.url.slice(7)
      : place.url;
    const safeCanonical = place.canonicalURL.startsWith("http://")
      ? "https://" + place.canonicalURL.slice(7)
      : place.canonicalURL;

    const latStr = get(["latitude", "lat"]).trim();
    const lngStr = get(["longitude", "lng", "lon"]).trim();
    let coordinates;
    if (latStr !== "" && lngStr !== "") {
      const lat = Number(latStr.replace(",", "."));
      const lng = Number(lngStr.replace(",", "."));
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      ) {
        throw Error("INVALID_EXPORTED_COORDINATES");
      }
      coordinates = { lat, lng, source: "csv" };
    } else if (place.lat !== null && place.lng !== null) {
      coordinates = { lat: place.lat, lng: place.lng, source: "maps-url" };
    }

    items.push({
      name,
      url: safeUrl,
      canonicalUrl: safeCanonical,
      ...(place.cid && /^\d+$/.test(place.cid)
        ? { cid: BigInt(place.cid).toString() }
        : {}),
      ...(place.placeId ? { placeId: place.placeId } : {}),
      ...(coordinates ? { coordinates } : {}),
    });
    if (items.length > 20000) throw Error("COLLECTION_TOO_LARGE");
  }
  return items;
}

/**
 * Extrait les listes cibles (« Gnouf » et/ou « Gnouf à faire ») depuis les archives ZIP
 * renvoyées par Google Data Portability. Ignore toutes les autres listes personnelles.
 */
export async function readTargetArchives(urls, fetcher = fetch) {
  if (!Array.isArray(urls) || !urls.length || urls.length > 20) {
    throw Error("ARCHIVE_URLS_MISSING");
  }
  const found = new Map();
  let totalBytes = 0;
  let decodedBytes = 0;

  for (const url of urls) {
    const blob = await downloadArchive(url, fetcher);
    totalBytes += blob.length;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw Error("ARCHIVE_TOO_LARGE");

    const reader = new ZipReader(new Uint8ArrayReader(blob), {
      useWebWorkers: false,
    });
    try {
      const entries = await reader.getEntries();
      if (entries.length > 100000) throw Error("ARCHIVE_TOO_MANY_ENTRIES");
      for (const entry of entries) {
        if (entry.directory || !/\.csv$/i.test(entry.filename)) continue;
        const target = matchTargetList(entry.filename);
        if (!target) continue;
        if (found.has(target.id)) {
          throw Error("GNOUF_LIST_AMBIGUOUS");
        }
        decodedBytes += entry.uncompressedSize;
        if (entry.encrypted || decodedBytes > MAX_CSV_BYTES) {
          throw Error("COLLECTION_TOO_LARGE");
        }
        const text = await entry.getData(new TextWriter(), {
          checkSignature: true,
        });
        found.set(target.id, {
          id: target.id,
          sourceName: target.sourceName,
          items: parseMapsCSV(text),
        });
      }
    } finally {
      await reader.close();
    }
  }

  if (!found.size) {
    throw Error("GNOUF_LIST_MISSING");
  }

  return TARGET_LISTS.flatMap((t) => (found.has(t.id) ? [found.get(t.id)] : []));
}
