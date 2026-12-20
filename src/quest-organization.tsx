import { useState } from "react";
import type { Data, Q } from "./model";
import { TagsInput } from "./metadata";
export function QuestOrganization({
  d,
  q,
  onSave,
}: {
  d: Data;
  q: Q;
  onSave: (q: Q) => Promise<void>;
}) {
  const [tags, T] = useState(q.tags ?? []),
    [friend, F] = useState(q.friend),
    [error, E] = useState("");
  return (
    <details className="extra-details">
      <summary>Tags et recommandation de cette quête</summary>
      <TagsInput d={d} value={tags} label="Tags de la quête" onChange={T} />
      <label>
        Recommandé par pour cette quête
        <input value={friend} onChange={(e) => F(e.target.value)} />
      </label>
      <button
        className="soft-button"
        onClick={async () => {
          try {
            await onSave({ ...q, tags, friend });
            E("Informations enregistrées");
          } catch {
            E("Écriture impossible. Ta saisie est conservée.");
          }
        }}
      >
        Enregistrer l’organisation
      </button>
      {error && <p role="status">{error}</p>}
    </details>
  );
}
