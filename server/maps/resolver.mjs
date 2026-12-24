import { placeFromURL } from "../../shared/maps-csv.mjs";

export const GEO_MASK = "id,location,attributions";
export const GEO_CACHE_TTL_MS = 7 * 86400000;
export const MAX_BATCH_SIZE = 20;

const RESOLVE_ENDPOINT = "https://mapstools.googleapis.com/v1:resolveMapsUrls";
const DETAILS_PREFIX = "https://places.googleapis.com/v1/places/";

const validPlaceId = (id) =>
  typeof id === "string" &&
  id.length > 0 &&
  id.length < 512 &&
  /^[A-Za-z0-9_-]+$/.test(id);

const validCoord = (lat, lng) =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;

const safeHttpUrl = (raw) => {
  if (typeof raw !== "string") return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
};

function classifyGoogleKeyError(status, payload) {
  const errStatus = String(payload?.error?.status ?? "");
  const message = String(payload?.error?.message ?? "");
  const reasons = Array.isArray(payload?.error?.details)
    ? payload.error.details.map((d) => String(d?.reason ?? ""))
    : [];

  if (
    reasons.includes("API_KEY_INVALID") ||
    /API key not valid/i.test(message)
  ) {
    return Object.assign(new Error("MAPS_API_KEY_INVALID"), {
      code: "MAPS_API_KEY_INVALID",
      status: 403,
    });
  }
  if (
    reasons.includes("SERVICE_DISABLED") ||
    reasons.includes("API_KEY_SERVICE_BLOCKED") ||
    reasons.includes("API_KEY_HTTP_REFERRER_BLOCKED") ||
    errStatus === "PERMISSION_DENIED" ||
    status === 403
  ) {
    return Object.assign(new Error("MAPS_API_NOT_ENABLED"), {
      code: "MAPS_API_NOT_ENABLED",
      status: 403,
    });
  }
  return null;
}

/**
 * Résout jusqu'à 20 lieux Google Maps (URL → Place ID → coordonnées Essentials).
 * Réutilise exactement le pipeline validé du POC (8/8 lieux) sans stockage durable.
 */
export async function resolveCoordinatesBatch(
  rawPlaces,
  {
    apiKey,
    fetcher = fetch,
    now = Date.now,
    ttlMs = GEO_CACHE_TTL_MS,
  } = {},
) {
  if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
    throw Object.assign(new Error("RESOLVER_KEY_MISSING"), {
      code: "RESOLVER_KEY_MISSING",
      status: 503,
    });
  }
  if (!Array.isArray(rawPlaces) || !rawPlaces.length) {
    throw Object.assign(new Error("PLACES_REQUIRED"), {
      code: "PLACES_REQUIRED",
      status: 400,
    });
  }
  if (rawPlaces.length > MAX_BATCH_SIZE) {
    throw Object.assign(new Error("BATCH_TOO_LARGE"), {
      code: "BATCH_TOO_LARGE",
      status: 400,
    });
  }

  const key = apiKey.trim();
  const clampedTtl = Math.min(30 * 86400000, Math.max(60000, ttlMs));
  const coordinates = [];
  const failures = [];
  const validItems = [];

  for (const item of rawPlaces) {
    const id = typeof item?.id === "string" ? item.id.slice(0, 128) : "";
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    const explicitPlaceId = validPlaceId(item?.placeId) ? item.placeId : null;
    if (!id) {
      failures.push({ id: "", error: "INVALID_ITEM" });
      continue;
    }
    const parsed = url ? placeFromURL(url) : null;
    if (!explicitPlaceId && !parsed) {
      failures.push({ id, error: "INVALID_MAPS_URL" });
      continue;
    }
    validItems.push({
      id,
      url: parsed?.url ?? url,
      placeId:
        explicitPlaceId ??
        (validPlaceId(parsed?.placeId) ? parsed.placeId : null),
    });
  }

  const resolvedIds = new Map();
  const toResolve = [];
  for (const item of validItems) {
    if (item.placeId) resolvedIds.set(item.id, item.placeId);
    else toResolve.push(item);
  }

  if (toResolve.length) {
    let response;
    try {
      response = await fetcher(RESOLVE_ENDPOINT, {
        method: "POST",
        headers: {
          "X-Goog-Api-Key": key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ urls: toResolve.map((p) => p.url) }),
        redirect: "error",
        signal: AbortSignal.timeout(25000),
      });
    } catch {
      throw Object.assign(new Error("MAPS_RESOLUTION_UNAVAILABLE"), {
        code: "MAPS_RESOLUTION_UNAVAILABLE",
        status: 502,
      });
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const keyErr = classifyGoogleKeyError(response.status, body);
      if (keyErr) throw keyErr;
      throw Object.assign(new Error("MAPS_RESOLUTION_FAILED"), {
        code: "MAPS_RESOLUTION_FAILED",
        status: 502,
      });
    }
    if (
      !Array.isArray(body?.entities) ||
      body.entities.length !== toResolve.length
    ) {
      throw Object.assign(new Error("MAPS_RESOLUTION_INVALID"), {
        code: "MAPS_RESOLUTION_INVALID",
        status: 502,
      });
    }
    toResolve.forEach((item, index) => {
      const placeResource = body.entities[index]?.place;
      const failed = Boolean(body.failedRequests?.[index]);
      if (
        !failed &&
        typeof placeResource === "string" &&
        placeResource.startsWith("places/")
      ) {
        const pid = placeResource.slice(7);
        if (validPlaceId(pid)) {
          resolvedIds.set(item.id, pid);
          return;
        }
      }
      failures.push({ id: item.id, error: "PLACE_ID_UNRESOLVED" });
    });
  }

  for (const item of validItems) {
    const placeId = resolvedIds.get(item.id);
    if (!placeId) continue;

    let response;
    try {
      response = await fetcher(DETAILS_PREFIX + encodeURIComponent(placeId), {
        method: "GET",
        headers: {
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": GEO_MASK,
        },
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      failures.push({ id: item.id, placeId, error: "DETAILS_UNAVAILABLE" });
      continue;
    }

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const keyErr = classifyGoogleKeyError(response.status, body);
      if (keyErr) throw keyErr;
      failures.push({ id: item.id, placeId, error: "DETAILS_FAILED" });
      continue;
    }

    const lat = body?.location?.latitude;
    const lng = body?.location?.longitude;
    if (body?.id !== placeId || !validCoord(lat, lng)) {
      failures.push({ id: item.id, placeId, error: "COORDINATES_MISSING" });
      continue;
    }

    const acquiredAt = now();
    const attribution = (
      Array.isArray(body.attributions) ? body.attributions : []
    )
      .map((a) => {
        const name = String(a?.provider ?? "").slice(0, 300);
        const url = safeHttpUrl(a?.providerUri);
        return url ? { name, url } : { name };
      })
      .filter((a) => a.name);

    coordinates.push({
      id: item.id,
      placeId,
      lat,
      lng,
      acquiredAt,
      expiresAt: acquiredAt + clampedTtl,
      attribution,
    });
  }

  return { coordinates, failures };
}
