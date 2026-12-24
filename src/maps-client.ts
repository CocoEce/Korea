import { z } from "zod";
import { CachedCoordinates, type Coordinates } from "./maps-cache";
import { db } from "./store";

export const MapsConfig = z.object({
  backendUrl: z.string().default(""),
  browserKey: z.string().default(""),
  mapId: z.string().default(""),
});
export type MapsConfiguration = z.infer<typeof MapsConfig>;

export type MapsHealth = {
  ok: boolean;
  oauthConfigured: boolean;
  placesConfigured: boolean;
  requiresSetupCode: boolean;
};

export type MapsRemoteStatus = {
  phase: string;
  receipt: string | null;
  error: string | null;
  nextAllowedAt: number | null;
  lastExportAt: number | null;
  grantExpiresAt: number | null;
  placesConfigured: boolean;
  canSync: boolean;
};

export type ResolveRequestPlace = {
  id: string;
  url: string;
  placeId?: string;
};

export type ResolvedPlaceCoordinate = Coordinates & {
  id: string;
};

export type ResolveFailure = {
  id: string;
  placeId?: string;
  error: string;
};

export type ResolveProgress = {
  done: number;
  total: number;
  resolved: number;
  failed: number;
};

const MAX_BATCH = 20;

export async function mapsConfig(): Promise<MapsConfiguration> {
  const envKey = String(
    (import.meta as any).env?.VITE_GOOGLE_MAPS_BROWSER_KEY ?? "",
  ).trim();
  const envMapId = String(
    (import.meta as any).env?.VITE_GOOGLE_MAPS_MAP_ID ?? "",
  ).trim();
  try {
    const r = await fetch("./maps-config.json", { cache: "no-store" });
    const raw = r.ok ? await r.json() : {};
    const c = MapsConfig.parse({
      ...raw,
      browserKey: raw?.browserKey?.trim() || envKey,
      mapId: raw?.mapId?.trim() || envMapId,
    });
    if (c.backendUrl) {
      const u = new URL(c.backendUrl);
      if (
        u.protocol !== "https:" &&
        !["localhost", "127.0.0.1"].includes(u.hostname)
      ) {
        throw Error("Adresse du service Google Maps non sécurisée");
      }
      if (u.username || u.password || u.search || u.hash) {
        throw Error("Adresse du service Google Maps invalide");
      }
    }
    return c;
  } catch {
    return MapsConfig.parse({ browserKey: envKey, mapId: envMapId });
  }
}

export function mapsBaseUrl(config: MapsConfiguration | null): string | null {
  const configured = config?.backendUrl?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const host = typeof location !== "undefined" ? location.hostname : "";
  if (host === "localhost" || host === "127.0.0.1") {
    return "./api/maps";
  }
  return null;
}

const ERROR_MESSAGES: Record<string, string> = {
  OAUTH_NOT_CONFIGURED:
    "La connexion Google OAuth n’est pas encore configurée sur le backend (client ID / secret requis côté serveur).",
  CONNECTION_CODE_INVALID: "Code d’accès incorrect.",
  CONNECTION_REQUIRED:
    "Session expirée : reconnecte ton compte Google Maps.",
  DISCONNECT_BEFORE_RECONNECT:
    "Un compte Google est déjà connecté. Déconnecte-le d’abord si tu veux changer de compte.",
  GOOGLE_CONSENT_EXPIRED:
    "L’autorisation Google a expiré (limite de 7 jours en mode test). Reconnecte Google Maps pour continuer.",
  GOOGLE_CONSENT_ONE_TIME_USED:
    "L’autorisation Google était à usage unique. Reconnecte ton compte pour lancer une nouvelle synchronisation.",
  GOOGLE_COOLDOWN_ACTIVE:
    "Google Data Portability autorise au maximum une synchronisation toutes les 24 heures.",
  GOOGLE_REGION_OR_ACCESS_DENIED:
    "Google Data Portability a refusé l’accès (vérifie la région du compte ou l’activation de l’API).",
  GOOGLE_EXPORT_FAILED:
    "L’export Google Data Portability a échoué côté Google. Tes lieux précédents restent conservés.",
  GNOUF_LIST_MISSING:
    "Aucune liste « Gnouf » ni « Gnouf à faire » trouvée dans ton compte Google Maps. Crée-les dans Google Maps puis réessaie.",
  GNOUF_LIST_AMBIGUOUS:
    "Plusieurs listes portent le même nom dans Google Maps. Renomme le doublon puis réessaie.",
  RESOLVER_KEY_MISSING:
    "La clé API Google Maps (Places) n’est pas encore configurée côté backend. Tes listes sont synchronisées et restent accessibles avec leurs liens Google Maps.",
  MAPS_API_KEY_INVALID:
    "La clé API Google Maps configurée côté backend est invalide. Vérifie MAPS_API_KEY dans .env.local.",
  MAPS_API_NOT_ENABLED:
    "La clé API Google Maps n’a pas accès à Maps Tools Resolution API ou Places API (New), ou possède une restriction HTTP incompatible avec les appels serveur.",
  COORDINATES_QUOTA_REACHED:
    "Le plafond de résolution de coordonnées est atteint pour aujourd’hui. Les autres lieux restent accessibles en liste.",
  MAPS_RESOLUTION_FAILED:
    "Google Maps a refusé la résolution d’URL. Vérifie la clé API serveur et les API activées.",
  PAIRING_EXPIRED:
    "Le délai de connexion a expiré. Relance « Connecter Google Maps ».",
};

export function mapsErrorMessage(code: string): string {
  return (
    ERROR_MESSAGES[code] ??
    "Service Google Maps momentanément indisponible. Tes données Gnouf restent intactes."
  );
}

export async function mapsSession(): Promise<{ token: string } | undefined> {
  return db.table("integrations").get("maps-session");
}

export async function clearMapsSession(): Promise<void> {
  await db.table("integrations").delete("maps-session");
  await db.table("integrations").delete("maps-pairing");
}

async function callMapsApi(
  config: MapsConfiguration | null,
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown; token?: string } = {},
) {
  const base = mapsBaseUrl(config);
  if (!base) {
    throw Object.assign(Error("OAUTH_NOT_CONFIGURED"), {
      code: "OAUTH_NOT_CONFIGURED",
    });
  }
  const method = options.method ?? (options.body !== undefined ? "POST" : "GET");
  let r: Response;
  try {
    r = await fetch(base + path, {
      method,
      headers: {
        ...(options.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(options.token ? { Authorization: "Bearer " + options.token } : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
      signal: AbortSignal.timeout(35000),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    throw Object.assign(Error("NETWORK_UNAVAILABLE"), {
      code: "NETWORK_UNAVAILABLE",
    });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String(data?.error ?? "SERVICE_UNAVAILABLE");
    throw Object.assign(Error(mapsErrorMessage(code)), { code, status: r.status });
  }
  return data;
}

export async function mapsHealth(
  config: MapsConfiguration | null,
): Promise<MapsHealth | null> {
  const base = mapsBaseUrl(config);
  if (!base) return null;
  try {
    const data = await callMapsApi(config, "/health", { method: "GET" });
    return {
      ok: Boolean(data.ok),
      oauthConfigured: Boolean(data.oauthConfigured),
      placesConfigured: Boolean(data.placesConfigured),
      requiresSetupCode: Boolean(data.requiresSetupCode),
    };
  } catch {
    return null;
  }
}

export async function connectGoogleMaps(
  config: MapsConfiguration | null,
  setupCode = "",
) {
  const result = await callMapsApi(config, "/connect", {
    method: "POST",
    body: setupCode ? { setupCode } : {},
  });
  const url = new URL(result.authorizationUrl);
  if (url.protocol !== "https:" || url.hostname !== "accounts.google.com") {
    throw Error("URL d’autorisation Google invalide");
  }
  await db
    .table("integrations")
    .put(
      { token: result.pairingToken, expiresAt: Date.now() + 10 * 60000 },
      "maps-pairing",
    );
  window.location.assign(url.href);
}

export async function finishGooglePairing(
  config: MapsConfiguration | null,
): Promise<{ paired: boolean; pending: boolean }> {
  const p = await db.table("integrations").get("maps-pairing");
  if (!p) return { paired: false, pending: false };
  if (p.expiresAt < Date.now()) {
    await db.table("integrations").delete("maps-pairing");
    return { paired: false, pending: false };
  }
  const result = await callMapsApi(config, "/pair", {
    method: "POST",
    body: {},
    token: p.token,
  });
  if (result.pending) return { paired: false, pending: true };
  if (result.token) {
    await db.table("integrations").put({ token: result.token }, "maps-session");
    await db.table("integrations").delete("maps-pairing");
    return { paired: true, pending: false };
  }
  return { paired: false, pending: false };
}

export async function mapsStatus(
  config: MapsConfiguration | null,
  token: string,
): Promise<MapsRemoteStatus> {
  return callMapsApi(config, "/status", { method: "GET", token });
}

export async function startMapsSync(
  config: MapsConfiguration | null,
  token: string,
): Promise<MapsRemoteStatus> {
  return callMapsApi(config, "/sync", { method: "POST", body: {}, token });
}

export async function fetchMapsSnapshot(
  config: MapsConfiguration | null,
  token: string,
) {
  return callMapsApi(config, "/snapshot", { method: "GET", token });
}

export async function disconnectGoogleMaps(
  config: MapsConfiguration | null,
  token: string,
) {
  try {
    await callMapsApi(config, "/disconnect", { method: "POST", body: {}, token });
  } finally {
    await clearMapsSession();
  }
}

export async function resolvePlacesCoordinates(
  config: MapsConfiguration | null,
  token: string,
  places: ResolveRequestPlace[],
  onProgress?: (progress: ResolveProgress) => void,
): Promise<{
  coordinates: ResolvedPlaceCoordinate[];
  failures: ResolveFailure[];
  unavailableMessage?: string;
}> {
  if (!places.length) return { coordinates: [], failures: [] };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      coordinates: [],
      failures: [],
      unavailableMessage:
        "Mode hors connexion : la résolution des coordonnées reprendra dès le retour du réseau.",
    };
  }

  const allCoordinates: ResolvedPlaceCoordinate[] = [];
  const allFailures: ResolveFailure[] = [];
  let done = 0;

  onProgress?.({ done: 0, total: places.length, resolved: 0, failed: 0 });

  for (let i = 0; i < places.length; i += MAX_BATCH) {
    const chunk = places.slice(i, i + MAX_BATCH);
    let payload: any;
    try {
      payload = await callMapsApi(config, "/coordinates", {
        method: "POST",
        body: { places: chunk },
        token,
      });
    } catch (e: any) {
      return {
        coordinates: allCoordinates,
        failures: allFailures,
        unavailableMessage:
          e instanceof Error
            ? e.message
            : mapsErrorMessage(String(e?.code ?? "SERVICE_UNAVAILABLE")),
      };
    }

    const rawCoords = Array.isArray(payload?.coordinates)
      ? payload.coordinates
      : [];
    for (const item of rawCoords) {
      const parsed = CachedCoordinates.safeParse(item);
      if (parsed.success && typeof item?.id === "string") {
        allCoordinates.push({ ...parsed.data, id: item.id });
      }
    }

    const rawFailures = Array.isArray(payload?.failures)
      ? payload.failures
      : [];
    for (const f of rawFailures) {
      if (typeof f?.id === "string") {
        allFailures.push({
          id: f.id,
          ...(typeof f.placeId === "string" ? { placeId: f.placeId } : {}),
          error: String(f.error ?? "UNRESOLVED"),
        });
      }
    }

    done += chunk.length;
    onProgress?.({
      done,
      total: places.length,
      resolved: allCoordinates.length,
      failed: allFailures.length,
    });
  }

  return { coordinates: allCoordinates, failures: allFailures };
}
