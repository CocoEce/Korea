import { useState, type ComponentType } from "react";
import { cats, xp, type Data, type V } from "./model";
import { meanRating, byRecent } from "./memory-view";
export function Comparator({
  d,
  Photo,
  visits = d.visits,
}: {
  d: Data;
  Photo: ComponentType<{ id: string }>;
  visits?: V[];
}) {
  const done = d.quests.filter((q) => visits.some((v) => v.q === q.id));
  const [a, A] = useState(""),
    [b, B] = useState("");
  const first = done.find((q) => q.id === a) ?? done[0];
  const second =
    done.find((q) => q.id === b && q.id !== first?.id) ??
    done.find((q) => q.id !== first?.id && q.c === first?.c) ??
    done.find((q) => q.id !== first?.id);
  return (
    <div className="memory-comparator">
      <h2>Deux découvertes, côte à côte</h2>
      {done.length < 2 ? (
        <p>Réalise deux quêtes pour les comparer.</p>
      ) : (
        <div className="compare-grid">
          {[first, second].map((q, i) => {
            if (!q) return null;
            const rows = visits.filter((v) => v.q === q.id).sort(byRecent),
              average = meanRating(rows);
            const picture =
              q.cover ?? rows.find((v) => v.photos.length)?.photos[0];
            return (
              <section key={i} className="compare-card">
                <label>
                  {i ? "Deuxième quête" : "Première quête"}
                  <select
                    aria-label={i ? "Deuxième quête" : "Première quête"}
                    value={q.id}
                    onChange={(e) => (i ? B : A)(e.target.value)}
                  >
                    {done
                      .filter((x) => x.id !== (i ? first?.id : second?.id))
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                </label>
                <div className={"compare-cover c" + q.c}>
                  {picture ? <Photo id={picture} /> : <span>{cats[q.c]}</span>}
                </div>
                <h3>{q.name}</h3>
                <span className="compare-category">{cats[q.c]}</span>
                <strong className="compare-score">
                  {average === null
                    ? "Non noté"
                    : average.toLocaleString("fr", {
                        maximumFractionDigits: 1,
                      }) + "/20"}
                </strong>
                <small>
                  {rows.filter((v) => v.rating !== null).length} note
                  {rows.filter((v) => v.rating !== null).length > 1 ? "s" : ""}{" "}
                  · {rows.length} réalisation{rows.length > 1 ? "s" : ""}
                </small>
                <p className="compare-xp">{xp(rows)} XP</p>
                <details className="compare-history">
                  <summary>Les expériences ({rows.length})</summary>
                  {rows.map((v) => (
                    <div className="compare-visit" key={v.id}>
                      <small>
                        {v.day} ·{" "}
                        {v.rating === null ? "Sans note" : v.rating + "/20"}
                      </small>
                      <p>{v.loc || q.city}</p>
                      <p>{v.note}</p>
                      <div className="photos">
                        {v.photos.map((id) => (
                          <Photo key={id} id={id} />
                        ))}
                      </div>
                    </div>
                  ))}
                </details>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
