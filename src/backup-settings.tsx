import { RecoveryPoints } from "./recovery-points";
import { exportReadable, exportRecord } from "./readable-export";
import { type Data } from "./model";
import { download } from "./store";
import {
  exportParts,
  prepareRestore,
  applyPrepared,
  discardPrepared,
} from "./backups";
export function BackupSettings({
  d,
  run,
  commit,
  onRestore,
  getCurrent,
}: {
  d: Data;
  getCurrent?: () => Data;
  run: (f: () => Promise<void>) => Promise<void>;
  commit: (d: Data) => Promise<void>;
  onRestore: (d: Data) => void;
}) {
  return (
    <section>
      <h2>Sauvegarde</h2>
      <p>
        Garde les ZIP dans Fichiers. Ils contiennent tes photos et notes en
        clair.
      </p>
      <button
        className="cta"
        onClick={() =>
          run(async () => {
            const current = getCurrent?.() ?? d;
            const result = await download(current);
            await commit(exportRecord(current, "complete", result));
          })
        }
      >
        Exporter ma sauvegarde
      </button>
      <button
        className="soft-button"
        onClick={() =>
          run(async () => {
            const current = getCurrent?.() ?? d;
            const result = await exportParts(current);
            await commit(exportRecord(current, "parts", result));
          })
        }
      >
        Exporter en plusieurs ZIP
      </button>
      <p>
        Parties d’environ 64 Mio. Autorise les téléchargements multiples et
        vérifie que tous les fichiers sont enregistrés.
      </p>
      <button
        className="soft-button"
        onClick={() =>
          run(async () => {
            const current = getCurrent?.() ?? d;
            const result = await exportReadable(current);
            await commit(exportRecord(current, "readable", result));
          })
        }
      >
        Exporter mon carnet lisible
      </button>
      <details className="extra-details">
        <summary>Derniers exports générés · {d.exports.length}</summary>
        <p>La génération ne confirme pas l’enregistrement dans Fichiers.</p>
        {d.exports.map((e) => (
          <p key={e.id}>
            {new Date(e.at).toLocaleString("fr")} ·{" "}
            {e.type === "complete"
              ? "ZIP complet"
              : e.type === "parts"
                ? "ZIP fractionnés"
                : "Carnet lisible"}{" "}
            · {(e.size / 1024 ** 2).toFixed(1)} Mio · {e.parts} fichier(s) ·{" "}
            {e.visits} souvenirs · {e.photos} photos
          </p>
        ))}
      </details>
      <RecoveryPoints
        d={d}
        run={run}
        onRestore={onRestore}
        getCurrent={getCurrent}
      />
      <label className="panel">
        Restaurer un ou plusieurs ZIP
        <input
          hidden
          type="file"
          accept=".zip"
          multiple
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length)
              run(async () => {
                const base = getCurrent?.() ?? d;
                const p = await prepareRestore(files, base);
                try {
                  if (
                    confirm(
                      "Remplacer les données par " +
                        p.d.visits.length +
                        " souvenirs ? Un point de récupération local conservera les données actuelles.",
                    )
                  )
                    onRestore(await applyPrepared(base, p));
                } finally {
                  await discardPrepared(p);
                }
              });
          }}
        />
      </label>
      <small>
        Pour une sauvegarde fractionnée, sélectionne toutes les parties
        ensemble. Aucune donnée n’est remplacée avant leur validation.
      </small>
    </section>
  );
}
