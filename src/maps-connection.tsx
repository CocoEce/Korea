import { useEffect, useState, useRef } from "react";
import type { Data } from "./model";
import type { MutateData } from "./data-mutation";
import { readMapsFiles } from "./maps-files";
import { applyMapsSnapshot, snapshotFingerprint } from "./maps-sync";
import {
  mapsAPI,
  mapsConfig,
  mapsSession,
  connectMaps,
  finishPairing,
  type MapsConfiguration,
} from "./maps-client";
import { saveCoordinates, coordinates } from "./maps-cache";
import { db } from "./store";
import { BottomSheet } from "./bottom-sheet";
import { total } from "./model";

export function MapsConnection({
  d,
  commit,
  onCoordinates,
  onConfig,
}: {
  d: Data;
  commit: MutateData;
  onCoordinates: () => void;
  onConfig: (c: MapsConfiguration) => void;
}) {
  const [config, C] = useState<MapsConfiguration | null>(null),
    [connected, S] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [status, T] = useState<any>(null),
    [preview, P] = useState<any>(null),
    [code, Code] = useState(""),
    [panel, O] = useState(false);
  const refreshing = useRef(false),
    attempted = useRef(new Set<string>());
  async function receive(result: any) {
    if (!result.snapshot) return;
    const fingerprint = await snapshotFingerprint(result.snapshot);
    const current = await (await import("./store")).load();
    const rebind=!!current.maps.connectionId&&current.maps.connectionId!==result.snapshot.connectionId;
    if (
      rebind ||
      current.places.some(
        (p) =>
          p.source !== "google-maps" &&
          p.deletedAt === undefined &&
          (p.geoXP ?? 0) > 0,
      )
    ) {
      const projected = applyMapsSnapshot(
        current,
        { ...result.snapshot, generation: current.maps.generation + 1 },
        fingerprint,
        { migrateManual: true, rebind },
      );
      P({
        snapshot: result.snapshot,
        fingerprint,
        counts: projected.maps.lastCounts,
        migrateManual: true,
        rebind,
        delta: total(projected) - total(current),
      });
      O(true);
      return;
    }
    await commit((current) =>
      applyMapsSnapshot(
        current,
        { ...result.snapshot, generation: current.maps.generation + 1 },
        fingerprint,
      ),
    );
  }
  async function missingCoordinates(c: MapsConfiguration, token: string) {
    const cache = await coordinates(),
      current = await (await import("./store")).load();
    const records = current.maps.records.filter(
      (r) =>
        r.lists.length &&
        !cache.some((p) => r.aliases.includes("place:" + p.placeId)),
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
      await commit((current) => ({
        ...current,
        maps: {
          ...current.maps,
          records: current.maps.records.map((r) => {
            const values = result.coordinates.filter((p: any) =>
              r.aliases.includes("cid:" + p.cid),
            );
            for (const p of values)
              if (
                current.maps.records.some(
                  (other) =>
                    other.place !== r.place &&
                    other.aliases.includes("place:" + p.placeId),
                )
              )
                throw Error(
                  "Identité Google à rapprocher avant de positionner ce lieu",
                );
            return {
              ...r,
              aliases: [
                ...new Set([
                  ...r.aliases,
                  ...values.map((p: any) => "place:" + p.placeId),
                ]),
              ] as string[],
            };
          }),
        },
      }));
      await saveCoordinates(result.coordinates);
      onCoordinates();
      if (result.failures?.length)
        E(
          "Certains lieux ne peuvent pas encore être positionnés. Leurs liens et notes restent disponibles.",
        );
    }
  }
  async function refresh(start = false, c = config) {
    if (!c?.enabled || refreshing.current) return;
    refreshing.current = true;
    try {
      const session = await mapsSession();
      if (!session) {
        S(false);
        return;
      }
      S(true);
      const state = await mapsAPI(
        c,
        start ? "/sync" : "/status",
        start ? {} : undefined,
        session.token,
      );
      T(state);
      if (state.phase === "ready") {
        const current = await (await import("./store")).load();
        if (!current.maps.receipts.some((r) => r.id === state.receipt))
          await receive(
            await mapsAPI(c, "/snapshot", undefined, session.token),
          );
        await missingCoordinates(c, session.token);
      } else if (!start && state.canSync && state.phase !== "working")
        T(await mapsAPI(c, "/sync", {}, session.token));
    } finally {
      refreshing.current = false;
    }
  }
  useEffect(() => {
    let active = true;
    mapsConfig()
      .then(async (c) => {
        if (!active) return;
        C(c);
        onConfig(c);
        if (c.enabled) {
          await finishPairing(c);
          await refresh(false, c);
        }
      })
      .catch(() => {
        if (active) E("Connexion indisponible. Le carnet reste accessible.");
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const resume = () => {
      if (config?.enabled && !document.hidden)
        finishPairing(config)
          .then(() => refresh())
          .catch((e) => E(e.message));
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, [config]);
  useEffect(() => {
    if (!connected || !config?.enabled) return;
    const timer = setInterval(() => {
      if (!document.hidden) refresh().catch((e) => E(e.message));
    }, 60000);
    return () => clearInterval(timer);
  }, [connected, config]);
  async function run(f: () => Promise<void>) {
    if (busy) return;
    B(true);
    E("");
    try {
      await f();
    } catch (e) {
      E(e instanceof Error ? e.message : "Opération impossible");
    } finally {
      B(false);
    }
  }
  const next = status?.nextAllowedAt ?? d.maps.nextAllowedAt;
  return (
    <section className="maps-connection">
      <div className="actions">
        <button className="soft-button" onClick={() => O(true)}>
          Google Maps · Gnouf
        </button>
        {connected && (
          <button
            className="soft-button"
            disabled={
              busy || status?.phase === "working" || (next && next > Date.now())
            }
            onClick={() => run(() => refresh(true))}
          >
            {status?.phase === "working"
              ? "Actualisation en cours…"
              : "Actualiser"}
          </button>
        )}
      </div>
      {!!d.maps.records.length && (
        <small>
          {d.maps.lastCounts?.unique ?? 0} lieux uniques ·{" "}
          {d.places
            .filter(
              (p) => p.source === "google-maps" && p.deletedAt === undefined,
            )
            .reduce((n, p) => n + (p.geoXP ?? 0), 0)}{" "}
          XP géographiques
        </small>
      )}
      {d.maps.lastSuccessAt && (
        <small>
          Dernier import réussi :{" "}
          {new Date(d.maps.lastSuccessAt).toLocaleString("fr")}
        </small>
      )}
      {next && (
        <small>
          Prochaine actualisation possible :{" "}
          {new Date(next).toLocaleString("fr")}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
      {panel && (
        <BottomSheet title="Ma liste Google Maps" onClose={() => O(false)}>
          <p>
            Enregistre tes lieux dans la liste Gnouf. Tes notes, photos et
            souvenirs restent sur cet appareil.
          </p>
          {!config?.enabled ? (
            <p>
              La connexion automatique attend son activation. Ton carnet reste
              utilisable.
            </p>
          ) : !connected ? (
            <>
              <label>
                Code de connexion
                <input
                  type="password"
                  autoComplete="off"
                  value={code}
                  onChange={(e) => Code(e.target.value)}
                />
              </label>
              <button
                className="cta"
                disabled={busy || !code}
                onClick={() => run(() => connectMaps(config, code))}
              >
                Connecter avec Google
              </button>
            </>
          ) : (
            <>
              <p>Connexion Google active · liste Gnouf</p>
              <button
                className="soft-button"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const session = await mapsSession();
                    await mapsAPI(config, "/disconnect", {}, session?.token);
                    await db.table("integrations").clear();
                    S(false);
                    T(null);
                  })
                }
              >
                Déconnecter et révoquer
              </button>
            </>
          )}
          <details className="extra-details">
            <summary>Importer un export de secours</summary>
            <p>
              Choisis le ZIP officiel ou Gnouf.csv dans Fichiers. Le secours
              ajoute les lieux sans retirer ceux qui sont absents du fichier.
            </p>
            <input
              aria-label="Importer la liste Gnouf"
              type="file"
              accept=".zip,.csv"
              multiple
              disabled={busy}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length)
                  void run(async () => {
                    const s = await readMapsFiles(files, d.maps.generation + 1);
                    const f = await snapshotFingerprint(s);
                    const projected = applyMapsSnapshot(d, s, f);
                    P({
                      snapshot: s,
                      fingerprint: f,
                      counts: projected.maps.lastCounts,
                    });
                  });
              }}
            />
          </details>
          {preview && (
            <section>
              <p>
                {preview.counts.unique} lieux uniques · {preview.counts.added}{" "}
                nouveaux · {preview.counts.removed} retirés
              </p>
              {preview.migrateManual && (
                <p>
                  L’ancien carnet et ses souvenirs sont conservés. Les anciens
                  crédits géographiques sont remplacés par 10 XP par lieu Google
                  unique : variation de {preview.delta} XP. Un point de
                  récupération sera conservé avant ce transfert.
                </p>
              )}
              {preview.rebind&&<p>La connexion Google a changé depuis ce carnet. Vérifie le compte et les retraits annoncés avant de confirmer. Les souvenirs et les anciennes annotations seront conservés.</p>}
              <button
                className="cta"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await commit((current) =>
                      applyMapsSnapshot(
                        current,
                        {
                          ...preview.snapshot,
                          generation: current.maps.generation + 1,
                        },
                        preview.fingerprint,
                        { migrateManual: preview.migrateManual === true, rebind:preview.rebind===true },
                      ),
                    );
                    P(null);
                    O(false);
                  })
                }
              >
                Importer ces lieux
              </button>
              <button className="soft-button" onClick={() => P(null)}>
                Annuler l’import
              </button>
            </section>
          )}
          <p>
            Un export incomplet ou une erreur ne retire jamais de lieux. Sans
            réseau, la liste et tes souvenirs restent disponibles.
          </p>
        </BottomSheet>
      )}
    </section>
  );
}
