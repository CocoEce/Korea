import { z } from "zod";
import { CachedCoordinates, type Coordinates } from "./maps-cache";

export const MapsConfig = z.object({
  resolverUrl: z.string().default(""),
  enabled: z.boolean().default(false),
  backendUrl: z.string().default(""),
  browserKey: z.string().default(""),
  mapId: z.string().default(""),
});
export type MapsConfiguration = z.infer<typeof MapsConfig>;

const MAX_BATCH = 20;

export async function mapsConfig(): Promise<MapsConfiguration> {
  try {
    const r = await fetch("./maps-config.json", { cache: "no-store" });
    if (!r.ok) return MapsConfig.parse({});
    const c = MapsConfig.parse(await r.json());
    if (c.resolverUrl) {
      const u = new URL(c.resolverUrl);
      if (
        u.protocol !== "https:" &&
        !["localhost", "127.0.0.1"].includes(u.hostname)
      ) {
        throw Error("Adresse du résolveur non sécurisée");
      }
      if (u.username || u.password || u.search || u.hash) {
        throw Error("Adresse du résolveur invalide");
      }
    }
    return c;
  } catch {
    return MapsConfig.parse({});
  }
}

export function resolveEndpointUrl(config: MapsConfiguration | null): string | null {
  const configured = config?.resolverUrl?.trim();
  if (configured) {
    return configured.replace(/\/$/, "") + "/resolve-coordinates";
  }
  const host = typeof location !== "undefined" ? location.hostname : "";
  if (host === "localhost" || host === "127.0.0.1") {
    return "./api/maps/resolve-coordinates";
  }
  return null;
}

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

const ERROR_MESSAGES: Record<string, string> = {
  RESOLVER_KEY_MISSING:
    "La clé API Google Maps n’est pas encore configurée sur le résolveur. Les lieux restent importés et accessibles dans la liste.",
  COORDINATES_QUOTA_REACHED:
    "Plafond quotidien de résolution atteint. Les lieux déjà positionnés restent affichés et les autres restent accessibles dans la liste.",
  MAPS_RESOLUTION_FAILED:
    "L’API Google Maps a refusé la résolution des URL. Vérifie la clé API et les API activées.",
  MAPS_RESOLUTION_UNAVAILABLE:
    "Service Google Maps momentanément indisponible. Tes lieux restent enregistrés.",
};

export function resolverErrorMessage(code: string): string {
  return (
    ERROR_MESSAGES[code] ??
    "Résolution des coordonnées impossible pour le moment. Tes lieux restent enregistrés."
  );
}

export async function resolvePlacesCoordinates(
  config: MapsConfiguration | null,
  places: ResolveRequestPlace[],
  onProgress?: (progress: ResolveProgress) => void,
): Promise<{
  coordinates: ResolvedPlaceCoordinate[];
  failures: ResolveFailure[];
  unavailableMessage?: string;
}> {
  if (!places.length) {
    return { coordinates: [], failures: [] };
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      coordinates: [],
      failures: [],
      unavailableMessage:
        "Mode hors connexion : les lieux sont importés et pourront être positionnés dès le retour du réseau.",
    };
  }
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint) {
    return {
      coordinates: [],
      failures: [],
      unavailableMessage:
        "Aucun résolveur de coordonnées configuré pour cette instance. Les lieux restent accessibles dans la liste avec leur lien Google Maps.",
    };
  }

  const allCoordinates: ResolvedPlaceCoordinate[] = [];
  const allFailures: ResolveFailure[] = [];
  let done = 0;

  onProgress?.({ done: 0, total: places.length, resolved: 0, failed: 0 });

  for (let i = 0; i < places.length; i += MAX_BATCH) {
    const chunk = places.slice(i, i + MAX_BATCH);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ places: chunk }),
        signal: AbortSignal.timeout(35000),
        cache: "no-store",
        credentials: "omit",
      });
    } catch {
      return {
        coordinates: allCoordinates,
        failures: allFailures,
        unavailableMessage:
          "Résolveur de coordonnées inaccessible. Les lieux importés restent enregistrés.",
      };
    }

    let payload: any = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      const code = String(payload?.error ?? "RESOLVER_ERROR");
      return {
        coordinates: allCoordinates,
        failures: allFailures,
        unavailableMessage: resolverErrorMessage(code),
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

    const rawFailures = Array.isArray(payload?.failures) ? payload.failures : [];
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
