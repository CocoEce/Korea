import { useEffect, useMemo, useRef, useState } from "react";
import type { Data } from "./model";
import type { MutateData } from "./data-mutation";
import { MAPS_LISTS, type MapsListIdType, type MapsPlace } from "./maps-model";
import { applyMapsSnapshot, snapshotFingerprint } from "./maps-sync";
import { coordinates, saveCoordinates, type Coordinates } from "./maps-cache";
import {
  clearMapsSession,
  connectGoogleMaps,
  disconnectGoogleMaps,
  fetchMapsSnapshot,
  finishGooglePairing,
  mapsConfig,
  mapsHealth,
  mapsSession,
  mapsStatus,
  resolvePlacesCoordinates,
  startMapsSync,
  type MapsConfiguration,
  type MapsHealth,
  type MapsRemoteStatus,
  type ResolveProgress,
} from "./maps-client";
import { load } from "./store";
import { GeoCanvas } from "./geo-canvas";
import "./maps.css";

function extractPlaceId(place: MapsPlace): string | undefined {
  const alias = place.aliases.find((a) => a.startsWith("place:"));
  return alias ? alias.slice(6) : undefined;
}

function resolvePosition(
  place: MapsPlace,
  cached: Coordinates[],
  now: number,
): { lat: number; lng: number } | null {
  if (place.lat !== null && place.lng !== null) {
    return { lat: place.lat, lng: place.lng };
  }
  const match = cached.find(
    (c) => c.expiresAt > now && place.aliases.includes("place:" + c.placeId),
  );
  return match ? { lat: match.lat, lng: match.lng } : null;
}

function formatDate(ts?: number | null): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MapsListsView({
  d,
  commit,
  active,
}: {
  d: Data;
  commit: MutateData;
  active: boolean;
}) {
  const [selectedList, setSelectedList] =
    useState<MapsListIdType>("maps-gnouf");
  const [selectedPlaceId, setSelectedPlaceId] = useState("");
  const [recenter, setRecenter] = useState(0);
  const [cached, setCached] = useState<Coordinates[]>([]);

  const [config, setConfig] = useState<MapsConfiguration | null>(null);
  const [health, setHealth] = useState<MapsHealth | null>(null);
  const [connected, setConnected] = useState(false);
  const [pairingPending, setPairingPending] = useState(false);
  const [remoteStatus, setRemoteStatus] = useState<MapsRemoteStatus | null>(
    null,
  );
  const [setupCode, setSetupCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState<ResolveProgress | null>(null);
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  const polling = useRef(false);

  const reloadCoordinates = () => {
    void coordinates()
      .then(setCached)
      .catch(() => setCached([]));
  };

  useEffect(() => {
    reloadCoordinates();
    const timer = setInterval(reloadCoordinates, 60000);
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  }, []);

  async function resolveMissing(
    c: MapsConfiguration | null,
    token: string,
    sourceData?: Data,
  ) {
    const current = sourceData ?? (await load());
    const cache = await coordinates();
    const now = Date.now();
    const validIds = new Set(
      cache.filter((item) => item.expiresAt > now).map((item) => item.placeId),
    );
    const missing = current.maps.places.filter((p) => {
      if (!p.lists.length) return false;
      if (p.lat !== null && p.lng !== null) return false;
      const pid = extractPlaceId(p);
      return !(pid && validIds.has(pid));
    });
    if (!missing.length) return;

    const result = await resolvePlacesCoordinates(
      c,
      token,
      missing.map((p) => {
        const pid = extractPlaceId(p);
        return { id: p.id, url: p.url, ...(pid ? { placeId: pid } : {}) };
      }),
      setProgress,
    );
    setProgress(null);

    if (result.coordinates.length) {
      await saveCoordinates(result.coordinates);
      const byRecordId = new Map(
        result.coordinates.map((item) => [item.id, item.placeId]),
      );
      await commit((curr) => ({
        ...curr,
        maps: {
          ...curr.maps,
          places: curr.maps.places.map((p) => {
            const placeId = byRecordId.get(p.id);
            if (!placeId) return p;
            const alias = "place:" + placeId;
            return p.aliases.includes(alias)
              ? p
              : { ...p, aliases: [...p.aliases, alias] };
          }),
        },
      }));
      reloadCoordinates();
    }

    if (result.unavailableMessage) {
      setNotice(result.unavailableMessage);
    } else if (result.failures.length) {
      setNotice(
        `${result.coordinates.length} lieu(x) positionné(s), ${result.failures.length} introuvable(s) dans Google Maps (conservés dans la liste).`,
      );
    } else if (result.coordinates.length) {
      setNotice(
        `${result.coordinates.length} lieu(x) positionné(s) sur la carte.`,
      );
    }
  }

  async function refreshConnection(
    c: MapsConfiguration | null = config,
    triggerSync = false,
  ) {
    if (polling.current || !navigator.onLine) return;
    polling.current = true;
    try {
      const pairing = await finishGooglePairing(c).catch(() => ({
        paired: false,
        pending: false,
      }));
      setPairingPending(pairing.pending);

      const session = await mapsSession();
      if (!session) {
        setConnected(false);
        setRemoteStatus(null);
        return;
      }
      setConnected(true);

      const status = triggerSync
        ? await startMapsSync(c, session.token)
        : await mapsStatus(c, session.token);
      setRemoteStatus(status);
      setError("");

      if (status.phase === "ready" && status.receipt) {
        const current = await load();
        let nextData = current;
        if (!current.maps.receipts.some((r) => r.id === status.receipt)) {
          const result = await fetchMapsSnapshot(c, session.token);
          if (result?.snapshot) {
            const fingerprint = await snapshotFingerprint(result.snapshot);
            await commit((curr) => {
              nextData = applyMapsSnapshot(
                curr,
                { ...result.snapshot, generation: curr.maps.generation + 1 },
                fingerprint,
              );
              return nextData;
            });
          }
        }
        await resolveMissing(c, session.token, nextData);
      }
    } catch (e: any) {
      if (e?.code === "CONNECTION_REQUIRED") {
        await clearMapsSession();
        setConnected(false);
        setRemoteStatus(null);
      }
      setError(
        e instanceof Error
          ? e.message
          : "Service Google Maps momentanément indisponible.",
      );
    } finally {
      polling.current = false;
    }
  }

  useEffect(() => {
    let alive = true;
    mapsConfig().then(async (c) => {
      if (!alive) return;
      setConfig(c);
      const h = await mapsHealth(c);
      if (!alive) return;
      setHealth(h);
      await refreshConnection(c, false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Reprise automatique au retour de l'authentification Google ou pendant un export en cours
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && config) {
        void refreshConnection(config, false);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [config]);

  useEffect(() => {
    if (
      !config ||
      !online ||
      !(remoteStatus?.phase === "working" || pairingPending)
    ) {
      return;
    }
    const timer = setInterval(() => {
      void refreshConnection(config, false);
    }, 15000);
    return () => clearInterval(timer);
  }, [config, online, remoteStatus?.phase, pairingPending]);

  const counts = useMemo(() => {
    const map: Record<MapsListIdType, number> = {
      "maps-gnouf": 0,
      "maps-gnouf-a-faire": 0,
    };
    for (const p of d.maps.places) {
      for (const l of p.lists) map[l] = (map[l] ?? 0) + 1;
    }
    return map;
  }, [d.maps.places]);

  const activeMeta =
    MAPS_LISTS.find((l) => l.id === selectedList) ?? MAPS_LISTS[0];

  const listPlaces = useMemo(
    () =>
      d.maps.places
        .filter((p) => p.lists.includes(selectedList))
        .sort((a, b) => a.name.localeCompare(b.name, "fr")),
    [d.maps.places, selectedList],
  );

  const now = Date.now();
  const positionedWithSource = useMemo(
    () =>
      listPlaces.flatMap((p) => {
        if (p.lat !== null && p.lng !== null) {
          return [
            {
              id: p.id,
              name: p.name,
              lat: p.lat,
              lng: p.lng,
              color: activeMeta.color,
              fromPlaces: false,
              attributions: [] as Array<{ name: string; url?: string }>,
            },
          ];
        }
        const match = cached.find(
          (c) => c.expiresAt > now && p.aliases.includes("place:" + c.placeId),
        );
        return match
          ? [
              {
                id: p.id,
                name: p.name,
                lat: match.lat,
                lng: match.lng,
                color: activeMeta.color,
                fromPlaces: true,
                attributions: match.attribution ?? [],
              },
            ]
          : [];
      }),
    [listPlaces, cached, activeMeta.color],
  );
  const positioned = positionedWithSource;
  const hasPlacesCoords = positionedWithSource.some((p) => p.fromPlaces);
  const placesAttributions = useMemo(() => {
    const seen = new Map<string, { name: string; url?: string }>();
    for (const p of positionedWithSource) {
      for (const a of p.attributions) {
        if (a.name && !seen.has(a.name)) seen.set(a.name, a);
      }
    }
    return [...seen.values()];
  }, [positionedWithSource]);

  const unpositionedCount = listPlaces.length - positioned.length;
  const totalUnpositioned = useMemo(
    () =>
      d.maps.places.filter(
        (p) => p.lists.length > 0 && !resolvePosition(p, cached, now),
      ).length,
    [d.maps.places, cached],
  );

  const selectedPlace =
    listPlaces.find((p) => p.id === selectedPlaceId) ?? null;

  useEffect(() => {
    if (selectedPlaceId && !listPlaces.some((p) => p.id === selectedPlaceId)) {
      setSelectedPlaceId("");
    }
  }, [selectedList, listPlaces, selectedPlaceId]);

  const isSyncing =
    busy ||
    remoteStatus?.phase === "working" ||
    remoteStatus?.phase === "initiating";
  const cooldownActive = Boolean(
    remoteStatus?.nextAllowedAt && remoteStatus.nextAllowedAt > now,
  );
  const consentExpired = remoteStatus?.phase === "expired";

  async function handleConnect() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await connectGoogleMaps(config, setupCode);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Impossible de démarrer la connexion Google.",
      );
      setBusy(false);
    }
  }

  async function handleSync() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await refreshConnection(config, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const session = await mapsSession();
      if (session) await disconnectGoogleMaps(config, session.token);
      setConnected(false);
      setRemoteStatus(null);
      setNotice(
        "Compte Google déconnecté. Tes lieux déjà synchronisés restent conservés sur cet appareil.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Déconnexion impossible pour le moment.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryCoordinates() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const session = await mapsSession();
      if (!session) {
        setError("Connecte d’abord ton compte Google Maps.");
        return;
      }
      await resolveMissing(config, session.token);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="maps-lists-view" aria-label="Carte Google Maps">
      <div className="title">
        <h1>Carte</h1>
        {connected && !consentExpired ? (
          <button
            className="soft-button"
            type="button"
            disabled={isSyncing || !online || cooldownActive}
            onClick={() => void handleSync()}
          >
            {isSyncing ? "Synchronisation…" : "Synchroniser mes listes"}
          </button>
        ) : (
          <button
            className="soft-button"
            type="button"
            disabled={busy || !online}
            onClick={() => void handleConnect()}
          >
            Connecter Google Maps
          </button>
        )}
      </div>

      <section className="maps-account-bar" aria-label="Connexion Google Maps">
        {!online ? (
          <p className="maps-hint">
            Mode hors connexion : tes listes déjà synchronisées restent
            disponibles.
          </p>
        ) : !connected || consentExpired ? (
          <div className="maps-connect-box">
            <p>
              {consentExpired
                ? "Ton autorisation Google a expiré. Reconnecte ton compte pour actualiser « Gnouf » et « Gnouf à faire »."
                : "Connecte ton compte Google pour récupérer directement tes listes « Gnouf » et « Gnouf à faire » via les API officielles Google."}
            </p>
            {health && !health.oauthConfigured && (
              <p className="maps-warning" role="status">
                Configuration OAuth Google requise sur le backend avant la
                première connexion réelle.
              </p>
            )}
            {health?.requiresSetupCode && (
              <label className="maps-code-field">
                Code d’accès
                <input
                  type="password"
                  autoComplete="off"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                />
              </label>
            )}
            <button
              type="button"
              className="cta"
              disabled={busy || (health?.requiresSetupCode && !setupCode)}
              onClick={() => void handleConnect()}
            >
              {consentExpired
                ? "Reconnecter Google Maps"
                : "Connecter Google Maps"}
            </button>
          </div>
        ) : (
          <div className="maps-connected-box">
            <div className="maps-connected-row">
              <strong>Compte Google connecté</strong>
              <button
                type="button"
                className="maps-link-btn"
                disabled={busy}
                onClick={() => void handleDisconnect()}
              >
                Déconnecter
              </button>
            </div>
            <p className="maps-hint">
              {d.maps.lastSuccessAt
                ? `Dernière synchronisation : ${formatDate(d.maps.lastSuccessAt)}`
                : "Aucune synchronisation effectuée pour le moment."}
            </p>
            {remoteStatus?.phase === "working" && (
              <div className="maps-working-row" role="status">
                <span>
                  Export Google en cours (2 à 10 min habituellement)…
                </span>
                <button
                  type="button"
                  className="soft-button"
                  disabled={busy}
                  onClick={() => void refreshConnection(config, false)}
                >
                  Vérifier
                </button>
              </div>
            )}
            {cooldownActive && remoteStatus?.phase !== "working" && (
              <small className="maps-hint">
                Prochaine synchronisation autorisée par Google :{" "}
                {formatDate(remoteStatus?.nextAllowedAt)}
              </small>
            )}
            {remoteStatus?.grantExpiresAt && (
              <small className="maps-hint">
                Autorisation Google valide jusqu’au{" "}
                {formatDate(remoteStatus.grantExpiresAt)}
              </small>
            )}
          </div>
        )}

        {progress && (
          <div className="maps-progress" aria-live="polite">
            <p>
              Positionnement des lieux : {progress.done} / {progress.total} (
              {progress.resolved} trouvé{progress.resolved > 1 ? "s" : ""})
            </p>
            <progress value={progress.done} max={progress.total} />
          </div>
        )}

        {notice && (
          <p className="maps-notice" role="status">
            {notice}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>

      <div
        className="maps-list-switcher"
        role="tablist"
        aria-label="Choisir une liste Google Maps"
      >
        {MAPS_LISTS.map((list) => {
          const isCurrent = selectedList === list.id;
          return (
            <button
              key={list.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              className={
                (list.id === "maps-gnouf-a-faire" ? "secondary " : "") +
                (isCurrent ? "on" : "")
              }
              onClick={() => {
                setSelectedList(list.id);
                setSelectedPlaceId("");
              }}
            >
              <span>{list.name}</span>
              <span className="maps-list-count">{counts[list.id]}</span>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="maps-stage">
          <GeoCanvas
            points={positioned}
            selectedId={selectedPlaceId}
            onSelect={setSelectedPlaceId}
            recenterSignal={recenter}
          />
          <div className="maps-toolbar">
            <span>
              {positioned.length} point{positioned.length > 1 ? "s" : ""} sur la
              carte ({activeMeta.name})
            </span>
            {positioned.length > 0 && (
              <button
                type="button"
                className="soft-button"
                onClick={() => setRecenter((n) => n + 1)}
              >
                Recentrer
              </button>
            )}
          </div>
          {hasPlacesCoords && (
            <small className="maps-hint">
              Coordonnées temporaires Google Places (cache 7 j)
              {placesAttributions.length > 0 && (
                <>
                  {" · "}
                  {placesAttributions.map((a, idx) => (
                    <span key={a.name}>
                      {idx > 0 ? ", " : ""}
                      {a.url ? (
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {a.name}
                        </a>
                      ) : (
                        a.name
                      )}
                    </span>
                  ))}
                </>
              )}
            </small>
          )}
        </div>
      )}

      {selectedPlace && (
        <article
          className="maps-selected-card"
          aria-label="Lieu sélectionné sur la carte"
        >
          <div className="maps-selected-head">
            <h2>{selectedPlace.name}</h2>
            <button
              type="button"
              className="maps-close-btn"
              aria-label="Fermer la fiche du lieu"
              onClick={() => setSelectedPlaceId("")}
            >
              ✕
            </button>
          </div>
          <div className="maps-badges">
            {selectedPlace.lists.map((id) => {
              const meta = MAPS_LISTS.find((l) => l.id === id);
              if (!meta) return null;
              return (
                <span
                  key={id}
                  className={
                    "maps-badge" +
                    (id === "maps-gnouf-a-faire" ? " secondary" : "")
                  }
                >
                  {meta.name}
                </span>
              );
            })}
          </div>
          <a
            className="maps-open-link"
            href={selectedPlace.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ouvrir dans Google Maps
          </a>
        </article>
      )}

      {!listPlaces.length ? (
        <div className="maps-empty">
          <p>
            Aucun lieu synchronisé dans <strong>{activeMeta.name}</strong> pour
            le moment.
          </p>
        </div>
      ) : (
        <>
          {unpositionedCount > 0 && (
            <div className="maps-unpositioned-bar" role="status">
              <p className="maps-unpositioned-note">
                {unpositionedCount} lieu{unpositionedCount > 1 ? "x" : ""} de «{" "}
                {activeMeta.name} » sans coordonnées GPS sur la carte.
              </p>
              {connected && online && totalUnpositioned > 0 && (
                <button
                  type="button"
                  className="soft-button"
                  disabled={busy}
                  onClick={() => void handleRetryCoordinates()}
                >
                  Positionner
                </button>
              )}
            </div>
          )}
          <details className="extra-details" open={positioned.length === 0}>
            <summary>
              Lieux de « {activeMeta.name} » ({listPlaces.length})
            </summary>
            <div className="maps-simple-list">
              {listPlaces.map((place) => (
                <div className="maps-simple-row" key={place.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedPlaceId(place.id)}
                  >
                    {place.name}
                  </button>
                  <a
                    href={place.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ouvrir ${place.name} dans Google Maps`}
                  >
                    Google Maps
                  </a>
                </div>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
