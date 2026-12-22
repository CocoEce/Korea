import { useEffect, useState } from "react";
import {
  db,
  app,
  images,
  ids,
  snapshotBefore,
  download,
  PROGRESSION_POINT,
  type RecoveryPoint,
} from "./store";
import { migrate, ledger, type Data } from "./model";

export async function recoverPoint(prev: Data, id: string) {
  return db.transaction("rw", app, images, db.table("snapshots"), async () => {
    const actual = await app.get("main");
    if (actual?.revision !== prev.revision)
      throw Error("Une autre fenêtre a modifié les données");
    const point = await db.table<RecoveryPoint>("snapshots").get(id);
    if (!point) throw Error("Point de récupération absent");
    const d = ledger({
      ...migrate(point.data),
      revision: prev.revision + 1,
      changed: Date.now(),
    });
    for (const v of d.visits)
      d.events.push({
        id: `xp-${d.revision}-${d.events.length}`,
        sequence: d.events.length + d.geoEvents.length,
        q: v.q,
        visit: v.id,
        c: d.quests.find((q) => q.id === v.q)!.c,
        at: d.changed,
        delta: 0,
        reason: "gain",
        action: "restoration",
      });
    for (const p of d.places)
      if (p.discoveredAt !== undefined)
        d.geoEvents.push({
          id: crypto.randomUUID(),
          sequence: d.events.length + d.geoEvents.length,
          place: p.id,
          at: d.changed,
          delta: 0,
          action: "restoration",
        });
    for (const photo of ids(d))
      if (!(await images.get(photo)))
        throw Error("Photo absente : données actuelles conservées");
    if (id !== PROGRESSION_POINT) await db.table("snapshots").delete(id);
    await snapshotBefore(prev, "Avant récupération locale");
    await app.put(d, "main");
    return d;
  });
}
export function RecoveryPoints({
  d,
  run,
  onRestore,
  getCurrent,
}: {
  d: Data;
  run: (f: () => Promise<void>) => Promise<void>;
  onRestore: (d: Data) => void;
  getCurrent?: () => Data;
}) {
  const [points, P] = useState<RecoveryPoint[]>([]),
    [revision, R] = useState(0);
  useEffect(() => {
    db.table<RecoveryPoint>("snapshots")
      .orderBy("at")
      .reverse()
      .toArray()
      .then(P);
  }, [d.revision, revision]);
  return (
    <details className="extra-details">
      <summary>
        Points de récupération locaux · {points.length}/
        {points.some((p) => p.id === "before-progression-v2") ? 4 : 3}
      </summary>
      <p>
        Un point conserve les données précédant une restauration ZIP ou la
        migration de progression. Les photos sont réutilisées sur cet appareil.
        Ce n’est pas une copie dans Fichiers ou iCloud.
      </p>
      {points.map((point) => (
        <section key={point.id}>
          <b>{point.label}</b>
          <small>
            {new Date(point.at).toLocaleString("fr")} ·{" "}
            {point.data.visits.length} souvenirs · {point.ids.length} photos
          </small>
          <div className="actions">
            <button
              className="soft-button"
              onClick={() => {
                if (
                  confirm(
                    "Revenir à ce point ? L’état actuel sera conservé à sa place.",
                  )
                )
                  run(async () =>
                    onRestore(
                      await recoverPoint(getCurrent?.() ?? d, point.id),
                    ),
                  );
              }}
            >
              Revenir à ce point
            </button>
            <button
              className="soft-button"
              onClick={() =>
                run(async () => {
                  await download(point.data);
                })
              }
            >
              Exporter ce point
            </button>
            <button
              className="danger-button"
              onClick={() => {
                if (
                  confirm(
                    "Supprimer ce point de récupération ? Ses photos qui ne sont plus utilisées ailleurs seront effacées. Exporte d’abord une copie si nécessaire.",
                  )
                )
                  run(async () => {
                    const latest = getCurrent?.() ?? d;
                    await db.transaction(
                      "rw",
                      app,
                      images,
                      db.table("snapshots"),
                      async () => {
                        const current = await app.get("main");
                        if (current?.revision !== latest.revision)
                          throw Error("Recharge avant de supprimer ce point");
                        await db.table("snapshots").delete(point.id);
                        const keep = new Set(ids(latest));
                        for (const p of await db
                          .table<RecoveryPoint>("snapshots")
                          .toArray())
                          for (const id of p.ids) keep.add(id);
                        await images.bulkDelete(
                          (await images.toCollection().primaryKeys()).filter(
                            (id) => !keep.has(id),
                          ),
                        );
                      },
                    );
                    R((n) => n + 1);
                  });
              }}
            >
              Supprimer ce point
            </button>
          </div>
        </section>
      ))}
    </details>
  );
}
