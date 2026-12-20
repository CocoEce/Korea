import { useState, type ComponentType } from "react";
import { cats, xp, type Data } from "./model";
export function Comparator({
  d,
  Photo,
}: {
  d: Data;
  Photo: ComponentType<{ id: string }>;
}) {
  const done = d.quests.filter((q) => d.visits.some((v) => v.q === q.id));
  const [a, A] = useState(done[0]?.id ?? ""),
    [b, B] = useState(
      done.find((q) => q.c === done[0]?.c && q.id !== done[0]?.id)?.id ??
        done[1]?.id ??
        "",
    );
  return (
    <>
      <h2>Deux découvertes, côte à côte</h2>
      {done.length < 2 ? (
        <p>Réalise deux quêtes pour les comparer.</p>
      ) : (
        <div className="compare-grid">
          {[
            [a, A],
            [b, B],
          ].map(([id, set], i) => {
            const q = done.find((q) => q.id === id),
              visits = d.visits.filter((v) => v.q === id),
              rated = visits.filter((v) => v.rating !== null);
            return (
              <section key={i}>
                <label>
                  {i ? "Deuxième quête" : "Première quête"}
                  <select
                    value={id as string}
                    onChange={(e) => (set as typeof A)(e.target.value)}
                  >
                    {done
                      .filter((q) => q.id !== (i ? a : b))
                      .map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.name}
                        </option>
                      ))}
                  </select>
                </label>
                {q && (
                  <>
                    <small>{cats[q.c]}</small>
                    {visits.find((v) => v.photos.length)?.photos[0] && (
                      <Photo
                        id={visits.find((v) => v.photos.length)!.photos[0]}
                      />
                    )}
                    <h3>
                      {rated.length
                        ? (
                            rated.reduce((n, v) => n + v.rating!, 0) /
                            rated.length
                          ).toFixed(1) + "/20"
                        : "Non noté"}
                    </h3>
                    <p>
                      {visits.length} réalisations · {xp(visits)} XP
                    </p>
                    {visits.map((v) => (
                      <div className="compare-visit" key={v.id}>
                        <small>
                          {v.day} ·{" "}
                          {v.rating === null ? "Sans note" : v.rating + "/20"}
                        </small>
                        <p>{v.loc}</p>
                        <p>{v.note}</p>
                        <div className="photos">
                          {v.photos.map((id) => (
                            <Photo key={id} id={id} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
