import { createHash } from "node:crypto";
import path from "node:path";
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
const fold = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
const headerKey = (value) => fold(value).replace(/[^a-z0-9]/g, "");
export function csvRows(text) {
  const rows = [];
  let row = [],
    value = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (quoted || !value) quoted = !quoted;
      else value += c;
    } else if (c === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else value += c;
  }
  if (quoted) throw Error("CSV_QUOTES");
  if (value || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}
const mapHosts = new Set([
  "google.com",
  "www.google.com",
  "maps.google.com",
  "google.fr",
  "www.google.fr",
  "maps.google.fr",
  "google.co.kr",
  "www.google.co.kr",
  "maps.google.co.kr",
  "google.co.uk",
  "www.google.co.uk",
  "maps.google.co.uk",
]);
export function placeFromURL(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const short = ["maps.app.goo.gl", "goo.gl"].includes(url.hostname);
  if (
    !short &&
    !(
      mapHosts.has(url.hostname) &&
      (url.pathname.startsWith("/maps") || url.hostname.startsWith("maps."))
    )
  )
    return null;
  if (url.username || url.password) return null;
  let decoded = url.pathname + url.search;
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  const placeId =
    url.searchParams.get("query_place_id") ??
    decoded.match(/(?:place_id:|!1s)(ChI[a-zA-Z0-9_-]+)/)?.[1];
  const pair = decoded.match(/0x[0-9a-f]+:(0x[0-9a-f]+)/i)?.[1];
  let cid = url.searchParams.get("cid") ?? url.searchParams.get("ludocid");
  if (pair)
    try {
      cid = BigInt(pair).toString();
    } catch {}
  const coord = decoded.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  let lat = null,
    lng = null;
  if (coord) {
    lat = +coord[1];
    lng = +coord[2];
  }
  const center = decoded.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  // @lat,lng peut décrire le centre de la carte, pas le lieu.
  const viewport = center ? { lat: +center[1], lng: +center[2] } : null;
  if (
    lat !== null &&
    (!Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      !Number.isFinite(lng) ||
      Math.abs(lng) > 180)
  ) {
    lat = null;
    lng = null;
  }
  for (const key of [...url.searchParams.keys()])
    if (/^utm_|^(?:g_st|entry|hl|authuser)$/i.test(key))
      url.searchParams.delete(key);
  url.searchParams.sort();
  url.hash = "";
  const aliases = [];
  if (placeId) aliases.push("place:" + placeId);
  if (cid && /^\d+$/.test(cid)) aliases.push("cid:" + BigInt(cid).toString());
  aliases.push("url:" + url.href);
  return {
    url: text,
    canonicalURL: url.href,
    placeId: placeId ?? null,
    cid: cid ?? null,
    lat,
    lng,
    viewport,
    aliases,
    strong: aliases.some((x) => !x.startsWith("url:")),
    short,
  };
}
export function parseCollection(filename, text) {
  const rows = csvRows(text);
  const urlKeys = ["url", "itemcontenturl", "lien", "googlemapsurl"];
  const index = rows.findIndex(
    (r, i) => i < 50 && r.map(headerKey).some((h) => urlKeys.includes(h)),
  );
  if (index < 0) return null;
  const fields = rows[index].map(headerKey),
    records = [];
  const get = (r, keys) => {
    const i = fields.findIndex((h) => keys.includes(h));
    return i < 0 ? "" : (r[i] ?? "");
  };
  let nonMap = 0,
    empty = 0;
  const dataRows = rows.slice(index + 1).filter((r) => r.some((v) => v.trim()));
  for (const row of dataRows) {
    const rawURL = get(row, urlKeys).trim();
    if (!rawURL) {
      empty++;
      continue;
    }
    const place = placeFromURL(rawURL);
    if (!place) {
      nonMap++;
      continue;
    }
    const latitude = get(row, ["latitude", "lat"]);
    const longitude = get(row, ["longitude", "lng", "lon", "long"]);
    const hasCSVCoordinates =
      latitude.trim() !== "" &&
      longitude.trim() !== "" &&
      Number.isFinite(Number(latitude)) &&
      Number.isFinite(Number(longitude)) &&
      Math.abs(Number(latitude)) <= 90 &&
      Math.abs(Number(longitude)) <= 180;
    const csvPlaceId = get(row, ["placeid", "googleplaceid"]).trim();
    const csvCid = get(row, ["cid", "googlecid"]).trim();
    if (csvPlaceId) {
      place.placeId = csvPlaceId;
      place.aliases.push("place:" + csvPlaceId);
      place.strong = true;
    }
    if (/^\d+$/.test(csvCid)) {
      place.cid = BigInt(csvCid).toString();
      place.aliases.push("cid:" + place.cid);
      place.strong = true;
    }
    records.push({
      ...place,
      lat: hasCSVCoordinates ? Number(latitude) : place.lat,
      lng: hasCSVCoordinates ? Number(longitude) : place.lng,
      coordinateSource: hasCSVCoordinates
        ? "csv"
        : place.lat !== null
          ? "maps-url"
          : null,
      name: get(row, ["title", "name", "nom", "titre"]),
      note: get(row, ["note", "notes"]),
      comment: get(row, ["comment", "commentaire"]),
      exportedId: get(row, ["placeid", "id", "itemid"]),
      rawValues: rows[index].map((_, i) => row[i] ?? ""),
    });
  }
  const normalized = filename.replaceAll("\\", "/").normalize("NFC");
  return {
    schemaVersion: 2,
    id: digest("saved.collections|" + normalized),
    name: path.posix.basename(normalized).replace(/\.csv$/i, ""),
    sourcePath: normalized,
    columns: rows[index],
    fields: rows[index].map((name, i) => ({
      name,
      index: i,
      total: dataRows.length,
      populated: dataRows.filter((r) => (r[i] ?? "").trim()).length,
      examples: [
        ...new Set(dataRows.map((r) => r[i] ?? "").filter((v) => v.trim())),
      ].slice(0, 3),
    })),
    description: rows.slice(0, index).filter((r) => r.some(Boolean)),
    records,
    nonMap,
    empty,
  };
}
export function summarize(collections) {
  return collections.map((c) => ({
    id: c.id,
    name: c.name,
    rows: c.records.length,
    nonMap: c.nonMap,
    withPlaceId: c.records.filter((p) => p.placeId).length,
    withCid: c.records.filter((p) => p.cid).length,
    withCoordinates: c.records.filter((p) => p.lat !== null).length,
    shortLinks: c.records.filter((p) => p.short).length,
    columns: c.columns,
  }));
}
// Union des alias : un CID commun relie deux formes d'URL sans fusion par nom.
export function simulateSync(previous, collection, at, points = 5) {
  const state = structuredClone(
    previous ?? { identities: [], events: [], previous: [] },
  );
  const parent = new Map();
  const root = (a) => {
    if (!parent.has(a)) parent.set(a, a);
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(a) !== a) {
      const n = parent.get(a);
      parent.set(a, r);
      a = n;
    }
    return r;
  };
  const union = (aliases) => {
    if (!aliases.length) return;
    const first = root(aliases[0]);
    for (const a of aliases) parent.set(root(a), first);
  };
  for (const p of state.identities) union(p.aliases);
  for (const p of collection.records) union(p.aliases);
  const groups = new Map();
  for (const p of collection.records) {
    const key = root(p.aliases[0]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const old = state.identities;
  const current = [],
    newPlaces = [],
    ambiguous = [];
  for (const rows of groups.values()) {
    const aliases = [...new Set(rows.flatMap((r) => r.aliases))];
    const matches = old.filter((p) =>
      p.aliases.some((a) => root(a) === root(aliases[0])),
    );
    const key =
      matches[0]?.key ??
      digest(aliases.find((a) => !a.startsWith("url:")) ?? aliases[0]);
    const seen = matches.length > 0;
    const strong = rows.some((p) => p.strong);
    const event = state.events.find(
      (e) => matches.some((m) => m.key === e.place) || e.place === key,
    );
    const identity = {
      key,
      aliases: [...new Set([...aliases, ...matches.flatMap((m) => m.aliases)])],
      strong,
    };
    state.identities = state.identities.filter(
      (p) => !matches.some((m) => m.key === p.key),
    );
    state.identities.push(identity);
    current.push(key);
    if (!seen) newPlaces.push(key);
    if (!strong) ambiguous.push(key);
    // POC uniquement : jamais d’écriture dans la PWA. Un lien faible ne crédite rien.
    if (strong && !event)
      state.events.push({
        id: "maps-poc:" + key,
        place: key,
        at,
        delta: points,
        simulation: true,
      });
  }
  state.listSnapshots ??= {};
  const priorList = state.listSnapshots[collection.id] ?? [];
  const removed = priorList.filter((key) => !current.includes(key));
  const result = {
    rows: collection.records.length,
    unique: current.length,
    duplicates: collection.records.length - current.length,
    newPlaces: newPlaces.length,
    removed: removed.length,
    ambiguous: ambiguous.length,
    simulatedXP: state.events.reduce((n, e) => n + e.delta, 0),
    newSimulatedXP: state.events
      .filter(
        (e) => e.at === at && !previous?.events?.some((old) => old.id === e.id),
      )
      .reduce((n, e) => n + e.delta, 0),
  };
  state.previous = current;
  state.listSnapshots[collection.id] = current;
  return { state, result };
}
