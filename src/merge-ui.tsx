import { useState } from "react";
import type { MutateData } from "./data-mutation";
import { type Data, type Q, total } from "./model";
import { mergeQuests, undoMerge } from "./quest-merge";
export function QuestMerge({
  d,
  q,
  commit,
  onDone,
}: {
  d: Data;
  q: Q;
  commit: MutateData;
  onDone: () => void;
}) {
  const [target, T] = useState(""),
    [preview, P] = useState(false),
    [error, ErrorSet] = useState("");
  const next = target ? mergeQuests(d, q.id, target, 0) : null;
  return (
    <details className="extra-details">
      <summary>Fusionner avec une autre quête</summary>
      <p>
        Les souvenirs et leurs points sont conservés. Une récupération immédiate
        est disponible tant qu’aucune autre donnée n’est modifiée.
      </p>
      <label>
        Quête de destination
        <select
          value={target}
          onChange={(e) => {
            T(e.target.value);
            P(false);
          }}
        >
          <option value="">Choisir</option>
          {d.quests
            .filter(
              (x) =>
                x.id !== q.id && !x.mergedInto && x.deletedAt === undefined,
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
      </label>
      {next && (
        <>
          <p>
            {d.visits.filter((v) => v.q === q.id || v.q === target).length}{" "}
            expériences concernées · XP avant {total(d)}, après {total(next)}
          </p>
          <p>
            {q.c !== d.quests.find((x) => x.id === target)?.c
              ? "Catégories différentes : les expériences rejoignent la catégorie de destination."
              : "Même catégorie."}{" "}
            Le nom et les métadonnées de destination sont prioritaires ;
            l’original reste archivé. Les tags et recommandations sont réunis.
            En cas de deux rangs dans la même liste, le rang de destination est
            conservé.
          </p>
          {preview ? (
            <button
              className="soft-button"
              onClick={async () => {
                try {
                  await commit((d) => mergeQuests(d, q.id, target));
                  onDone();
                } catch (e) {
                  ErrorSet(String(e));
                }
              }}
            >
              Confirmer la fusion
            </button>
          ) : (
            <button className="soft-button" onClick={() => P(true)}>
              Vérifier et fusionner
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
export function MergeRecovery({ d, commit }: { d: Data; commit: MutateData }) {
  return (
    <details className="extra-details">
      <summary>Historique des fusions · {d.merges.length}</summary>
      {d.merges.map((m) => (
        <section key={m.id}>
          <p>
            {d.quests.find((q) => q.id === m.source)?.name} →{" "}
            {d.quests.find((q) => q.id === m.target)?.name}
          </p>
          <small>
            {new Date(m.at).toLocaleString("fr")}
            {m.undone ? " · annulée" : ""}
          </small>
          {!m.undone && m.snapshot && m.revision === d.revision && (
            <button
              className="soft-button"
              onClick={async () => {
                try {
                  await commit((d) => undoMerge(d, m.id));
                } catch {
                  alert(
                    "Récupération impossible. Les données actuelles sont conservées.",
                  );
                }
              }}
            >
              Récupérer avant cette fusion
            </button>
          )}
        </section>
      ))}
    </details>
  );
}
