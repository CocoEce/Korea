import { useEffect, useState } from "react";
import type { Data } from "./model";
import type { MutateData } from "./data-mutation";
import { MAPS_LISTS, type MapsImport, type MapsPlace } from "./maps-model";
import { readMapsFiles } from "./maps-files";
import { applyMapsSnapshot, snapshotFingerprint } from "./maps-sync";
import {
  mapsConfig,
  resolvePlacesCoordinates,
  type MapsConfiguration,
  type ResolveProgress,
} from "./maps-client";
import { coordinates, saveCoordinates } from "./maps-cache";
import { load } from "./store";
import { BottomSheet } from "./bottom-sheet";

type Preview = {
  snapshot: MapsImport;
  fingerprint: string;
  added: number;
  updated: number;
  duplicates: number;
  byList: Record<string, number>;
};

type ResolutionSummary = {
  resolved: number;
  failed: number;
  note?: string;
};

function extractPlaceId(place: MapsPlace): string | undefined {
  const alias = place.aliases.find((a) => a.startsWith("place:"));
  return alias ? alias.slice(6) : undefined;
}

export function MapsSyncSheet({
  d,
  commit,
  open,
  unpositionedCount,
  onClose,
  onCoordinates,
  onConfig,
}: {
  d: Data;
  commit: MutateData;
  open: boolean;
  unpositionedCount: number;
  onClose: () => void;
  onCoordinates: () => void;
  onConfig: (c: MapsConfiguration) => void;
}) {
  const [config, setConfig] = useState<MapsConfiguration | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [progress, setProgress] = useState<ResolveProgress | null>(null);
  const [summary, setSummary] = useState<ResolutionSummary | null>(null);

  useEffect(() => {
    let active = true;
    mapsConfig()
      .then((c) => {
        if (!active) return;
        setConfig(c);
        onConfig(c);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function resolveMissing(sourceData?: Data) {
    const current = sourceData ?? (await load());
    const cache = await coordinates();
    const now = Date.now();
    const validIds = new Set(
      cache.filter((c) => c.expiresAt > now).map((c) => c.placeId),
    );

    const missing = current.maps.places.filter((p) => {
      if (!p.lists.length) return false;
      if (p.lat !== null && p.lng !== null) return false;
      const pid = extractPlaceId(p);
      return !(pid && validIds.has(pid));
    });

    if (!missing.length) {
      setProgress(null);
      setSummary({
        resolved: 0,
        failed: 0,
        note: "Tous les lieux importés disposent déjà de coordonnées.",
      });
      return;
    }

    const requestPlaces = missing.map((p) => {
      const pid = extractPlaceId(p);
      return {
        id: p.id,
        url: p.url,
        ...(pid ? { placeId: pid } : {}),
      };
    });

    const result = await resolvePlacesCoordinates(
      config,
      requestPlaces,
      setProgress,
    );

    if (result.coordinates.length) {
      await saveCoordinates(result.coordinates);
      const byRecordId = new Map(
        result.coordinates.map((c) => [c.id, c.placeId]),
      );
      await commit((curr) => ({
        ...curr,
        maps: {
          ...curr.maps,
          places: curr.maps.places.map((p) => {
            const placeId = byRecordId.get(p.id);
            if (!placeId) return p;
            const alias = "place:" + placeId;
            if (p.aliases.includes(alias)) return p;
            return { ...p, aliases: [...p.aliases, alias] };
          }),
        },
      }));
      onCoordinates();
    }

    setProgress(null);
    setSummary({
      resolved: result.coordinates.length,
      failed: result.failures.length,
      note: result.unavailableMessage,
    });
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opération impossible");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <BottomSheet
      title="Importer mes listes Google Maps"
      onClose={() => {
        if (busy) return;
        setPreview(null);
        setError("");
        setSummary(null);
        onClose();
      }}
    >
      <div className="maps-sheet">
        <p>
          Importe tes listes <strong>Gnouf</strong> et{" "}
          <strong>Gnouf à faire</strong> depuis un export Google Takeout ou Data
          Portability (archive <code>.zip</code> ou fichiers{" "}
          <code>Gnouf.csv</code> / <code>Gnouf à faire.csv</code>).
        </p>
        <p className="maps-hint">
          Les nouveaux lieux sont ajoutés sans effacer les précédents ni créer
          de doublons. Les coordonnées manquantes sont résolues automatiquement.
        </p>

        {error && <p role="alert">{error}</p>}

        <label className="maps-file-picker">
          <span>Choisir un export ZIP ou CSV</span>
          <input
            aria-label="Importer des listes Google Maps"
            type="file"
            accept=".zip,.csv,text/csv,application/zip"
            multiple
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (!files.length) return;
              setSummary(null);
              void run(async () => {
                const snapshot = await readMapsFiles(
                  files,
                  d.maps.generation + 1,
                );
                const fingerprint = await snapshotFingerprint(snapshot);
                const projected = applyMapsSnapshot(d, snapshot, fingerprint);
                setPreview({
                  snapshot,
                  fingerprint,
                  added: projected.maps.lastCounts?.added ?? 0,
                  updated: projected.maps.lastCounts?.updated ?? 0,
                  duplicates: projected.maps.lastCounts?.duplicates ?? 0,
                  byList: projected.maps.lastCounts?.byList ?? {},
                });
              });
            }}
          />
        </label>

        {preview && (
          <section className="maps-preview">
            <p>
              <strong>Aperçu de l’import :</strong> {preview.added} nouveau(x),{" "}
              {preview.updated} déjà présent(s)
              {preview.duplicates > 0
                ? `, ${preview.duplicates} doublon(s) ignoré(s)`
                : ""}
              .
            </p>
            <ul className="maps-preview-counts">
              {MAPS_LISTS.map((l) => (
                <li key={l.id}>
                  {l.name} : {preview.byList[l.id] ?? 0} lieu(x)
                </li>
              ))}
            </ul>
            <div className="maps-sheet-actions">
              <button
                className="cta"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    let saved: Data | undefined;
                    await commit((curr) => {
                      saved = applyMapsSnapshot(
                        curr,
                        {
                          ...preview.snapshot,
                          generation: curr.maps.generation + 1,
                        },
                        preview.fingerprint,
                      );
                      return saved;
                    });
                    setPreview(null);
                    await resolveMissing(saved);
                  })
                }
              >
                Importer et positionner
              </button>
              <button
                className="soft-button"
                disabled={busy}
                onClick={() => setPreview(null)}
              >
                Annuler
              </button>
            </div>
          </section>
        )}

        {progress && (
          <section className="maps-progress" aria-live="polite">
            <p>
              Positionnement des lieux : {progress.done} / {progress.total} (
              {progress.resolved} trouvé{progress.resolved > 1 ? "s" : ""})
            </p>
            <progress value={progress.done} max={progress.total} />
          </section>
        )}

        {summary && (
          <section className="maps-summary" role="status">
            {summary.resolved > 0 && (
              <p>
                <strong>
                  {summary.resolved} lieu{summary.resolved > 1 ? "x" : ""}{" "}
                  positionné{summary.resolved > 1 ? "s" : ""} sur la carte.
                </strong>
              </p>
            )}
            {summary.failed > 0 && (
              <p>
                {summary.failed} lieu{summary.failed > 1 ? "x" : ""} introuvable
                {summary.failed > 1 ? "s" : ""} dans Google Maps (conservé
                {summary.failed > 1 ? "s" : ""} dans la liste avec lien direct).
              </p>
            )}
            {summary.note && <p>{summary.note}</p>}
            <button
              type="button"
              className="cta"
              onClick={() => {
                setSummary(null);
                onClose();
              }}
            >
              Voir la carte
            </button>
          </section>
        )}

        {!preview && !progress && unpositionedCount > 0 && (
          <button
            type="button"
            className="soft-button"
            disabled={busy}
            onClick={() => void run(() => resolveMissing())}
          >
            Résoudre les {unpositionedCount} position
            {unpositionedCount > 1 ? "s" : ""} manquante
            {unpositionedCount > 1 ? "s" : ""}
          </button>
        )}

        {d.maps.lastSuccessAt && (
          <small className="maps-hint">
            Dernière actualisation :{" "}
            {new Date(d.maps.lastSuccessAt).toLocaleString("fr-FR")}
          </small>
        )}
      </div>
    </BottomSheet>
  );
}
