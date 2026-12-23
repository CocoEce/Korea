import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
import { csvRows, placeFromURL } from "../../shared/maps-csv.mjs";
const MAX = 50 * 1024 ** 2;
function safeURL(raw) {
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
  )
    throw Error("ARCHIVE_HOST_REJECTED");
  return u;
}
export async function downloadArchive(raw, fetcher = fetch) {
  let url = safeURL(raw);
  for (let n = 0; n < 6; n++) {
    const r = await fetcher(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      url = safeURL(new URL(r.headers.get("location"), url));
      continue;
    }
    if (!r.ok || !r.body) throw Error("ARCHIVE_DOWNLOAD_FAILED");
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > MAX) throw Error("ARCHIVE_TOO_LARGE");
      chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks));
  }
  throw Error("ARCHIVE_REDIRECT_LIMIT");
}
const key = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function parseMapsCSV(text) {
  const rows = csvRows(text),
    h = rows.findIndex(
      (r) =>
        r.some((c) => key(c) === "url") &&
        r.some((c) => ["title", "name", "nom", "titre"].includes(key(c))),
    );
  if (h < 0) throw Error("CSV_HEADER_MISSING");
  const headers = rows[h].map(key),
    items = [];
  for (const row of rows.slice(h + 1)) {
    if (!row.some((x) => x.trim())) continue;
    const get = (keys) => row[headers.findIndex((h) => keys.includes(h))] ?? "";
    const name = get(["title", "name", "nom", "titre"]).trim(),
      url = get(["url"]).trim(),
      place = placeFromURL(url);
    if (
      !name ||
      name.length > 1000 ||
      !place?.strong ||
      !place.cid ||
      !/^\d+$/.test(place.cid) ||
      !url.startsWith("https:")
    )
      throw Error("PLACE_IDENTITY_REQUIRES_REVIEW");
    const lat = get(["latitude", "lat"]),
      lng = get(["longitude", "lng", "lon"]),
      fromCSV = lat.trim() !== "" && lng.trim() !== "";
    const coordinates = fromCSV
      ? { lat: Number(lat), lng: Number(lng), source: "csv" }
      : place.lat !== null && place.lng !== null
        ? { lat: place.lat, lng: place.lng, source: "maps-url" }
        : undefined;
    if (
      coordinates &&
      (!Number.isFinite(coordinates.lat) ||
        !Number.isFinite(coordinates.lng) ||
        Math.abs(coordinates.lat) > 90 ||
        Math.abs(coordinates.lng) > 180)
    )
      throw Error("INVALID_EXPORTED_COORDINATES");
    items.push({
      name,
      url,
      cid: BigInt(place.cid).toString(),
      ...(place.placeId ? { placeId: place.placeId } : {}),
      sourceNote: [get(["note", "notes"]), get(["comment", "commentaire"])]
        .filter(Boolean)
        .join("\n"),
      ...(coordinates ? { coordinates } : {}),
    });
    if (items.length > 20000) throw Error("COLLECTION_TOO_LARGE");
  }
  return items;
}
export async function readGnoufArchives(urls, fetcher = fetch) {
  if (!Array.isArray(urls) || !urls.length || urls.length > 20)
    throw Error("ARCHIVE_URLS_MISSING");
  const selected = [];
  let bytes = 0,
    decoded = 0;
  for (const url of urls) {
    const blob = await downloadArchive(url, fetcher);
    bytes += blob.length;
    if (bytes > MAX) throw Error("ARCHIVE_TOO_LARGE");
    const reader = new ZipReader(new Uint8ArrayReader(blob), {
      useWebWorkers: false,
    });
    try {
      const entries = await reader.getEntries();
      if (entries.length > 100000) throw Error("ARCHIVE_TOO_MANY_ENTRIES");
      for (const entry of entries) {
        if (
          entry.directory ||
          entry.filename
            .replaceAll("\\", "/")
            .split("/")
            .at(-1)
            ?.normalize("NFC") !== "Gnouf.csv"
        )
          continue;
        decoded += entry.uncompressedSize;
        if (entry.encrypted || decoded > 12 * 1024 ** 2)
          throw Error("COLLECTION_TOO_LARGE");
        selected.push(
          await entry.getData(new TextWriter(), { checkSignature: true }),
        );
      }
    } finally {
      await reader.close();
    }
  }
  if (selected.length !== 1) throw Error("GNOUF_LIST_MISSING_OR_AMBIGUOUS");
  return parseMapsCSV(selected[0]);
}
