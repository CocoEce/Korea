import { useEffect, useRef, useState } from "react";
import type { Data } from "./model";
import type { MutateData } from "./data-mutation";
import { MAPS_LISTS, type MapsImport } from "./maps-model";
import { readMapsFiles } from "./maps-files";
import { applyMapsSnapshot, snapshotFingerprint } from "./maps-sync";
import {
  connectMaps,
  finishPairing,
  mapsAPI,
  mapsConfig,
  mapsSession,
  type MapsConfiguration,
} from "./maps-client";
import { coordinates, saveCoordinates } from "./maps-cache";
import { db, load } from "./store";
import { BottomSheet } from "./bottom-sheet";

type Preview = {
  snapshot: MapsImport;
  fingerprint: string;
  added: number;
  updated: number;
  duplicates: number;
  byList: Record<string, number>;
};

export function MapsSyncSheet({
  d,
  commit,
  open,
  onClose,
  onCoordinates,
  onConfig,
}: {
  d: Data;
  commit: MutateData;
  open: boolean;
  onClose: () => void;
  onCoordinates: () => void;
  onConfig: (c: MapsConfiguration) => void;
}) {
  const [config, setConfig] = useState<MapsConfiguration | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<any>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [code, setCode] = useState("");
  const refreshing = useRef(false);
  const attempted = useRef(new Set<string>());

  async function missingCoordinates(c: MapsConfiguration, token: string) {
    const cache = await coordinates();
    const current = await load();
    const records = current.maps.places.filter(
      (p) =>
        p.lists.length > 0 &&
        p.lat === null &&
        !cache.some((coord) => p.aliases.includes("place:" + coord.placeId)),
    );
    const cids = records
      .flatMap((r) =>
        r.aliases
          .filter((a) => a.startsWith("cid:"))
          .slice(0, 1)
          .map((a) => a.slice(4)),
      )
      .filter((cid) => !attempted.current.has(cid));
    for (let i = 0; i < cids.length; i += 20) {
      const chunk = cids.slice(i, i + 20);
      chunk.forEach((cid) => attempted.current.add(cid));
      const result = await mapsAPI(c, "/coordinates", { cids: chunk }, token);
      await commit((curr) => ({
        ...curr,
        maps: {
          ...curr.maps,
          places: curr.maps.places.map((p) => {
            const values = (result.coordinates ?? []).filter((item: any) =>
              p.aliases.includes("cid:" + item.cid),
            );
            if (!values.length) return p;
            return {
              ...p,
              aliases: [
                ...new Set([
                  ...p.aliases,
                  ...values.map((item: any) => "place:" + item.placeId),
                ]),
              ],
            };
          }),
        },
      }));
      await saveCoordinates(result.coordinates ?? []);
      onCoordinates();
    }
  }

  async function refreshRemote(start = false, c = config) {
    if (!c?.enabled || refreshing.current) return;
    refreshing.current = true;
    try {
      const session = await mapsSession();
      if (!session) {
        setConnected(false);
        return;
      }
      setConnected(true);
      const state = await mapsAPI(
        c,
        start ? "/sync" : "/status",
        start ? {} : undefined,
        session.token,
      );
      setStatus(state);
      if (state.phase === "ready") {
        const current = await load();
        if (!current.maps.receipts.some((r) => r.id === state.receipt)) {
          const result = await mapsAPI(
            c,
            "/snapshot",
            undefined,
            session.token,
          );
          if (result.snapshot) {
            const fingerprint = await snapshotFingerprint(result.snapshot);
            await commit((curr) =>
              applyMapsSnapshot(
                curr,
                { ...result.snapshot, generation: curr.maps.generation + 1 },
                fingerprint,
              ),
            );
          }
        }
        await missingCoordinates(c, session.token);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Synchronisation Google indisponible",
      );
    } finally {
      refreshing.current = false;
    }
  }

  useEffect(() => {
    let active = true;
    mapsConfig()
      .then(async (c) => {
        if (!active) return;
        setConfig(c);
        onConfig(c);
        if (c.enabled) {
          await finishPairing(c).catch(() => {});
          await refreshRemote(false, c);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
      title="Actualiser mes listes Google Maps"
      onClose={() => {
        setPreview(null);
        setError("");
        onClose();
      }}
    >
      <div className="maps-sheet">
        <p>
          Importe tes listes <strong>Gnouf</strong> et{" "}
          <strong>Gnouf à faire</strong> depuis un export Google (archive{" "}
          <code>.zip</code> Google Takeout / Data Portability, ou fichiers{" "}
          <code>Gnouf.csv</code> et <code>Gnouf à faire.csv</code>).
        </p>
        <p className="maps-hint">
          Les nouveaux lieux sont ajoutés sans effacer les précédents ni créer
          de doublons.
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
              <strong>Aperçu de l’actualisation :</strong> {preview.added}{" "}
              nouveau(x), {preview.updated} déjà présent(s)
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
                    await commit((curr) =>
                      applyMapsSnapshot(
                        curr,
                        {
                          ...preview.snapshot,
                          generation: curr.maps.generation + 1,
                        },
                        preview.fingerprint,
                      ),
                    );
                    setPreview(null);
                    onClose();
                  })
                }
              >
                Importer ces lieux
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

        {config?.enabled && (
          <section className="maps-remote-box">
            <h3>Synchronisation automatique Google</h3>
            {!connected ? (
              <>
                <label>
                  Code de connexion
                  <input
                    type="password"
                    autoComplete="off"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
                <button
                  className="cta"
                  disabled={busy || !code}
                  onClick={() => void run(() => connectMaps(config, code))}
                >
                  Connecter avec Google
                </button>
              </>
            ) : (
              <div className="maps-sheet-actions">
                <button
                  className="cta"
                  disabled={busy}
                  onClick={() => void run(() => refreshRemote(true))}
                >
                  Lancer une synchronisation
                </button>
                <button
                  className="soft-button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const session = await mapsSession();
                      await mapsAPI(config, "/disconnect", {}, session?.token);
                      await db.table("integrations").clear();
                      setConnected(false);
                      setStatus(null);
                    })
                  }
                >
                  Déconnecter
                </button>
              </div>
            )}
            {status?.phase && (
              <small>État serveur : {String(status.phase)}</small>
            )}
          </section>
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
