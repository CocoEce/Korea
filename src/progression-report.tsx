import { useState } from "react";
import { BottomSheet } from "./bottom-sheet";
import { AVATARS } from "./avatar-config";
import type { Data } from "./model";
export function ProgressionReport({
  d,
  acknowledge,
}: {
  d: Data;
  acknowledge: () => Promise<void>;
}) {
  const [open, O] = useState(false);
  const report = d.progressionMigration;
  if (!report) return null;
  return (
    <>
      <button
        className="soft-button migration-report-trigger"
        onClick={(e) => {
          e.currentTarget.focus();
          O(true);
        }}
      >
        {report.acknowledged
          ? "Rapport de migration de la progression"
          : "Progression mise à jour · voir le bilan"}
      </button>
      {open && (
        <BottomSheet
          title="Ta progression est conservée"
          onClose={() => {
            O(false);
            if (!report.acknowledged) void acknowledge();
          }}
        >
          <p>
            Les nouvelles règles sont actives : niveau 30 à 10 000 XP. Tes
            anciennes réalisations gardent leurs points.
          </p>
          <dl className="migration-summary">
            <dt>Ancien niveau</dt>
            <dd>{report.oldLevel}/30</dd>
            <dt>Nouveau niveau</dt>
            <dd>{report.newLevel}/30</dd>
            <dt>XP conservés</dt>
            <dd>{report.xp} XP</dd>
            <dt>Avatars acquis conservés</dt>
            <dd>{report.avatarIds.length} évolutions + Tourisgnouf</dd>
          </dl>
          <ul>
            {report.avatarIds.map((id) => (
              <li key={id}>{AVATARS.find((a) => a.id === id)?.name}</li>
            ))}
          </ul>
          <p>
            Paliers en attente lors de la migration :{" "}
            {report.pendingLevels.length
              ? report.pendingLevels.join(", ")
              : "aucun"}
            .
          </p>
          <p>
            Un point local protège les données antérieures. Les réalisations à
            partir de maintenant gardent au moins 10 % après la quatrième. Les
            anciennes répétitions ne reçoivent aucun crédit rétroactif.
          </p>
          <p>
            Ce point reste sur cet appareil. Exporte aussi un ZIP dans Fichiers
            pour disposer d’une copie externe.
          </p>
        </BottomSheet>
      )}
    </>
  );
}
