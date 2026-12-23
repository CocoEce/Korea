// Parser reused from the validated local Data Portability POC. No network or storage.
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
