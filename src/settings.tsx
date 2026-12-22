import { useEffect, useState, type ReactNode } from "react";
import { type Data } from "./model";
import { db, ids, image, images, type RecoveryPoint } from "./store";
import { restoreVisit, restoreQuest } from "./lifecycle";
import { purgeQuest, purgePlace } from "./entity-trash";
import type { MutateData } from "./data-mutation";
export function StorageAndTrash({
  d,
  commit,
  advanced,
}: {
  d: Data;
  commit: MutateData;
  advanced?: ReactNode;
}) {
  const [usage, U] = useState<number | null>(null),
    [quota, Q] = useState<number | null>(null),
    [size, S] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      let bytes = new Blob([JSON.stringify(d)]).size;
      for (const point of await db.table<RecoveryPoint>("snapshots").toArray())
        bytes += point.size;
      for (const id of await images.toCollection().primaryKeys()) {
        bytes += (await image(id))?.size ?? 0;
      }
      if (alive) S(bytes);
      const estimate = await navigator.storage?.estimate?.();
      if (alive) {
        U(estimate?.usage ?? null);
        Q(estimate?.quota ?? null);
      }
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [d.revision]);
  const mb = (n: number) =>
    (n / 1024 ** 2).toLocaleString("fr", { maximumFractionDigits: 1 }) + " Mio";
  return (
    <>
      {quota !== null &&
        usage !== null &&
        (usage / quota > 0.85 || quota - usage < 30 * 1024 ** 2) && (
          <p role="alert">
            L’espace devient limité. Exporte une sauvegarde et vérifie tes
            fichiers avant de libérer des photos.
          </p>
        )}
      <details className="extra-details advanced-settings">
        <summary>Réglages avancés</summary>
        {advanced}
        <section>
          <h2>Stockage local</h2>
          <p>
            {d.visits.length} expériences · {ids(d).length} photos conservées
          </p>
          <p>Volume estimé : {mb(size)}</p>
          <p>
            {quota !== null && usage !== null
              ? "Disponible estimé : " + mb(Math.max(0, quota - usage))
              : "Espace disponible non communiqué par le navigateur"}
          </p>
          <p>
            Dernière sauvegarde générée :{" "}
            {d.backup ? new Date(d.backup).toLocaleString("fr") : "aucune"}
          </p>
        </section>
        <details className="extra-details">
          <summary>Préparations de sauvegarde</summary>
          <p>
            Une fermeture pendant une restauration peut laisser des photos
            temporaires. Ce nettoyage conserve les souvenirs et les originaux.
            Une restauration en cours dans une autre fenêtre devra être
            recommencée.
          </p>
          <button
            className="soft-button"
            onClick={async () => {
              if (
                confirm("Libérer uniquement les préparations temporaires ?")
              ) {
                await db.table("staging").clear();
                const e = await navigator.storage?.estimate?.();
                U(e?.usage ?? null);
              }
            }}
          >
            Libérer les fichiers temporaires
          </button>
        </details>
      </details>
      <details className="extra-details">
        <summary>Corbeille · {d.trash.length} souvenirs</summary>
        <p>
          Les photos restent ici jusqu’à ta décision. Aucun effacement
          automatique.
        </p>
        {d.trash.map((x) => (
          <section key={x.visit.id}>
            <b>{d.quests.find((q) => q.id === x.visit.q)?.name}</b>
            <small>
              {x.visit.day} · {x.visit.photos.length} photos
            </small>
            <div className="actions">
              <button
                onClick={() => commit((d) => restoreVisit(d, x.visit.id))}
              >
                Restaurer le souvenir
              </button>
              <button
                className="danger-button"
                onClick={() =>
                  confirm(
                    "Supprimer définitivement ce souvenir et ses photos ?",
                  ) &&
                  commit((d) => ({
                    ...d,
                    trash: d.trash.filter((y) => y.visit.id !== x.visit.id),
                  }))
                }
              >
                Supprimer définitivement
              </button>
            </div>
          </section>
        ))}
      </details>
      <details className="extra-details">
        <summary>
          Quêtes et lieux supprimés ·{" "}
          {d.quests.filter((q) => q.deletedAt !== undefined && !q.purged)
            .length +
            d.places.filter((p) => p.deletedAt !== undefined && !p.purged)
              .length}
        </summary>
        {d.quests
          .filter((q) => q.deletedAt !== undefined && !q.purged)
          .map((q) => (
            <section key={q.id}>
              <b>{q.name}</b>
              <div className="actions">
                <button onClick={() => commit((d) => restoreQuest(d, q.id))}>
                  Restaurer la quête et ses souvenirs
                </button>
                <button
                  className="danger-button"
                  onClick={() => {
                    if (
                      confirm(
                        "Supprimer définitivement cette quête ? Les photos encore utilisées ou conservées dans un point de récupération restent protégées.",
                      )
                    ) {
                      try {
                        commit((d) => purgeQuest(d, q.id));
                      } catch (e) {
                        alert(e instanceof Error ? e.message : String(e));
                      }
                    }
                  }}
                >
                  Supprimer définitivement la quête
                </button>
              </div>
            </section>
          ))}
        {d.places
          .filter((p) => p.deletedAt !== undefined && !p.purged)
          .map((p) => (
            <section key={p.id}>
              <b>{p.name}</b>
              <div className="actions">
                <button
                  onClick={() =>
                    commit((d) => ({
                      ...d,
                      places: d.places.map((x) =>
                        x.id === p.id ? { ...x, deletedAt: undefined } : x,
                      ),
                    }))
                  }
                >
                  Restaurer le lieu
                </button>
                <button
                  className="danger-button"
                  onClick={() => {
                    if (
                      confirm(
                        "Supprimer définitivement ce lieu et ses photos non utilisées ? Ses XP restent retirés. Les points de récupération éventuels gardent leur copie.",
                      )
                    ) {
                      try {
                        commit((d) => purgePlace(d, p.id));
                      } catch (e) {
                        alert(e instanceof Error ? e.message : String(e));
                      }
                    }
                  }}
                >
                  Supprimer définitivement le lieu
                </button>
              </div>
            </section>
          ))}
      </details>
    </>
  );
}
