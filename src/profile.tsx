import { useEffect } from "react";
import { cats, total, xp, type Data } from "./model";
export function PersonalStats({ d }: { d: Data }) {
  const rated = d.visits.filter((v) => v.rating !== null);
  return (
    <details className="extra-details">
      <summary>Mon voyage en chiffres</summary>
      <div className="stats-grid">
        {[
          ["Quêtes", new Set(d.visits.map((v) => v.q)).size],
          ["Expériences", d.visits.length],
          [
            "Photos",
            new Set([
              ...d.visits.flatMap((v) => v.photos),
              ...d.places
                .filter((p) => p.deletedAt === undefined)
                .flatMap((p) => p.photos),
              ...d.quests
                .filter((q) => q.deletedAt === undefined)
                .flatMap((q) => q.photos ?? []),
            ]).size,
          ],
          [
            "Adresses découvertes",
            d.places.filter(
              (p) =>
                p.kind === "address" &&
                p.discoveredAt !== undefined &&
                p.deletedAt === undefined,
            ).length,
          ],
          [
            "Quartiers découverts",
            d.places.filter(
              (p) =>
                p.kind === "district" &&
                p.discoveredAt !== undefined &&
                p.deletedAt === undefined,
            ).length,
          ],
          [
            "Villes découvertes",
            d.places.filter(
              (p) =>
                p.kind === "city" &&
                p.discoveredAt !== undefined &&
                p.deletedAt === undefined,
            ).length,
          ],
          [
            "Villes renseignées",
            new Set(
              d.visits
                .map((v) =>
                  d.quests
                    .find((q) => q.id === v.q)
                    ?.city.trim()
                    .toLocaleLowerCase(),
                )
                .filter(Boolean),
            ).size,
          ],
          [
            "Note moyenne",
            rated.length
              ? (
                  rated.reduce((n, v) => n + v.rating!, 0) / rated.length
                ).toFixed(1) + "/20"
              : "—",
          ],
        ].map(([label, value]) => (
          <p key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </p>
        ))}
      </div>
      <p>
        Géographie ·{" "}
        {d.places.reduce(
          (n, p) =>
            n +
            (p.discoveredAt !== undefined && p.deletedAt === undefined
              ? (p.geoXP ?? 0)
              : 0),
          0,
        )}{" "}
        XP
      </p>
      {cats.map((c, i) => {
        const qs = d.quests.filter(
          (q) => q.c === i && d.visits.some((v) => v.q === q.id),
        );
        const score = qs.reduce(
          (n, q) => n + xp(d.visits.filter((v) => v.q === q.id)),
          0,
        );
        return (
          <p key={c}>
            {c} · {qs.length} découvertes · {score} XP
            <progress max={total(d) || 1} value={score} />
          </p>
        );
      })}
    </details>
  );
}
export function LevelReward({
  level,
  onClose,
}: {
  level: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [level]);
  return (
    <div className="level-reward" role="status">
      <span>✦</span>
      <strong>Niveau {level} !</strong>
      <small>Une nouvelle page du voyage</small>
      <button onClick={onClose}>Continuer</button>
    </div>
  );
}
