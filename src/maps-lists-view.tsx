import { useEffect, useMemo, useState } from "react";
import type { Data } from "./model";
import type { MutateData } from "./data-mutation";
import { MAPS_LISTS, type MapsListIdType, type MapsPlace } from "./maps-model";
import { coordinates, type Coordinates } from "./maps-cache";
import type { MapsConfiguration } from "./maps-client";
import { GeoCanvas } from "./geo-canvas";
import { GoogleCanvas } from "./google-canvas";
import { MapsSyncSheet } from "./maps-sync-sheet";
import "./maps.css";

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
  const [syncOpen, setSyncOpen] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [cached, setCached] = useState<Coordinates[]>([]);
  const [config, setConfig] = useState<MapsConfiguration | null>(null);

  const reloadCoordinates = () => {
    void coordinates()
      .then(setCached)
      .catch(() => setCached([]));
  };

  useEffect(() => {
    reloadCoordinates();
    const timer = setInterval(reloadCoordinates, 60000);
    return () => clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    const map: Record<MapsListIdType, number> = {
      "maps-gnouf": 0,
      "maps-gnouf-a-faire": 0,
    };
    for (const p of d.maps.places) {
      for (const l of p.lists) {
        map[l] = (map[l] ?? 0) + 1;
      }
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
  const positioned = useMemo(
    () =>
      listPlaces.flatMap((p) => {
        const pos = resolvePosition(p, cached, now);
        return pos
          ? [
              {
                id: p.id,
                name: p.name,
                lat: pos.lat,
                lng: pos.lng,
                color: activeMeta.color,
              },
            ]
          : [];
      }),
    [listPlaces, cached, activeMeta.color],
  );

  const totalUnpositioned = useMemo(
    () =>
      d.maps.places.filter(
        (p) => p.lists.length > 0 && !resolvePosition(p, cached, now),
      ).length,
    [d.maps.places, cached],
  );

  const unpositionedCount = listPlaces.length - positioned.length;
  const selectedPlace = listPlaces.find((p) => p.id === selectedPlaceId) ?? null;

  useEffect(() => {
    if (selectedPlaceId && !listPlaces.some((p) => p.id === selectedPlaceId)) {
      setSelectedPlaceId("");
    }
  }, [selectedList, listPlaces, selectedPlaceId]);

  return (
    <section className="maps-lists-view" aria-label="Listes Google Maps">
      <div className="title">
        <h1>Carte</h1>
        <button
          className="soft-button"
          type="button"
          onClick={() => setSyncOpen(true)}
        >
          Actualiser
        </button>
      </div>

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
          {config?.enabled && config.browserKey ? (
            <GoogleCanvas
              points={positioned}
              onSelect={setSelectedPlaceId}
              config={config}
            />
          ) : (
            <GeoCanvas
              points={positioned}
              selectedId={selectedPlaceId}
              onSelect={setSelectedPlaceId}
              recenterSignal={recenter}
            />
          )}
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
            Aucun lieu enregistré dans <strong>{activeMeta.name}</strong> pour
            le moment.
          </p>
          <button
            type="button"
            className="cta"
            onClick={() => setSyncOpen(true)}
          >
            Importer mes listes Google Maps
          </button>
        </div>
      ) : (
        <>
          {unpositionedCount > 0 && (
            <div className="maps-unpositioned-bar" role="status">
              <p className="maps-unpositioned-note">
                {unpositionedCount} lieu{unpositionedCount > 1 ? "x" : ""} de «{" "}
                {activeMeta.name} » sans coordonnées GPS — accessible
                {unpositionedCount > 1 ? "s" : ""} ci-dessous.
              </p>
              <button
                type="button"
                className="soft-button"
                onClick={() => setSyncOpen(true)}
              >
                Positionner
              </button>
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

      <MapsSyncSheet
        d={d}
        commit={commit}
        open={syncOpen}
        unpositionedCount={totalUnpositioned}
        onClose={() => setSyncOpen(false)}
        onCoordinates={reloadCoordinates}
        onConfig={setConfig}
      />
    </section>
  );
}
