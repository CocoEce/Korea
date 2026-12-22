import { createRoot } from "react-dom/client";
import { useMemo, useState } from "react";
import { PROGRESSION, PROFILES } from "./progression-config";
import { compareProgression } from "./progression-simulation";
import { cats } from "./model";
import "./progression-lab.css";

const format = (n: number) => n.toLocaleString("fr");
const day = (s: string | null) =>
  s
    ? new Date(s + "T12:00:00Z").toLocaleDateString("fr", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "Non atteint à S26";
function Laboratory() {
  const [profile, P] = useState("balanced"),
    [curve, C] = useState("balanced"),
    [start, S] = useState(PROGRESSION.defaultStart),
    [seed, Seed] = useState(42),
    [initialMaps, I] = useState(193),
    [weight, W] = useState(PROGRESSION.maps.unitsPerPlace),
    [week, Week] = useState(21);
  const results = useMemo(
    () =>
      compareProgression({ start, seed, initialMaps, mapsInfluence: weight }),
    [start, seed, initialMaps, weight],
  );
  const result = results.find((r) => r.profile.id === profile)!,
    selected = result.curves.find((c) => c.id === curve)!,
    point = selected.weekly[week - 1],
    unitTotal = result.final.units.reduce((n, x) => n + x, 0),
    recommended = results
      .find((r) => r.profile.id === "balanced")!
      .curves.find((c) => c.id === "balanced")!;
  const exportResults = () => {
    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ version: 1, fictional: true, results }, null, 2)],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "gnouf-progression-fictive.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <main className="lab">
      <header className="lab-nav">
        <a href="./">← Le carnet</a>
        <span>GNOUF · ATELIER</span>
        <button onClick={exportResults}>Exporter JSON</button>
      </header>
      <section className="lab-intro">
        <span className="lab-kicker">LOT 4 · PROPOSITION</span>
        <h1>
          Six mois,
          <br />à ton rythme.
        </h1>
        <p>
          Comparer les courbes et comprendre les évolutions, avant de choisir.
        </p>
        <div className="lab-status">
          Simulation fictive · aucun XP attribué
          <br />
          <strong>
            Le carnet conserve ses seuils actuels : 528 XP au niveau 30.
          </strong>
        </div>
      </section>
      <section
        className="lab-card lab-controls"
        aria-label="Hypothèses de simulation"
      >
        <label>
          Profil de voyage
          <select value={profile} onChange={(e) => P(e.target.value)}>
            {PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="lab-inputs">
          <label>
            Départ hypothétique
            <input
              type="date"
              value={start}
              onChange={(e) => {
                if (
                  /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) &&
                  Number.isFinite(Date.parse(e.target.value))
                )
                  S(e.target.value);
              }}
            />
          </label>
          <label>
            Graine reproductible
            <input
              type="number"
              value={seed}
              min="0"
              max="1000000"
              onChange={(e) => {
                if (e.target.value && Number.isInteger(e.target.valueAsNumber))
                  Seed(Math.min(1000000, Math.max(0, e.target.valueAsNumber)));
              }}
            />
          </label>
        </div>
        <label className="lab-check">
          <input
            type="checkbox"
            checked={!!initialMaps}
            onChange={(e) => I(e.target.checked ? 193 : 0)}
          />{" "}
          Import initial de 193 lieux uniques (+1 930 XP)
        </label>
        <details>
          <summary>Comprendre les hypothèses</summary>
          <p>
            {result.profile.pace} expériences/semaine ·{" "}
            {Math.round(result.profile.repeat * 100)} % de répétition visée ·{" "}
            {Math.round(result.profile.enrichment * 100)} % de probabilité par
            bonus · {result.profile.maps} nouveaux lieux uniques/semaine.
          </p>
          <p>
            Difficultés 10/20/40/80/120 XP : poids 25/40/25/8/2 %. Répétitions :
            100/50/25/10 %, puis 0. Les données sont générées en mémoire et ne
            lisent pas le voyage.
          </p>
          <label>
            Influence Culture proposée par lieu : {weight.toFixed(2)} unité
            <input
              type="range"
              min="0"
              max="0.2"
              step="0.01"
              value={weight}
              onChange={(e) => W(Number(e.target.value))}
            />
          </label>
          <p>
            Plafond de 10 % des unités de quêtes dans chaque fenêtre
            récente/historique. Sans quête dans une fenêtre : aucune influence
            Maps. La géographie réelle garde un poids de zéro.
          </p>
        </details>
      </section>
      <section className="lab-card">
        <div className="lab-section-heading">
          <span>LA TRAJECTOIRE</span>
          <h2>À quelle vitesse grandir ?</h2>
        </div>
        <div className="lab-legend" aria-label="Courbe à examiner">
          {result.curves.map((c) => (
            <button
              key={c.id}
              aria-pressed={curve === c.id}
              style={{ borderColor: c.color }}
              onClick={() => C(c.id)}
            >
              <i style={{ background: c.color }} />
              {c.name}
              <small>{format(c.final)} XP</small>
            </button>
          ))}
        </div>
        <svg
          className="lab-chart"
          viewBox="0 0 640 290"
          role="img"
          aria-label="Niveau par semaine pour quatre courbes"
        >
          {[1, 10, 20, 30].map((n) => (
            <g key={n}>
              <path
                d={`M40 ${250 - ((n - 1) / 29) * 220} H620`}
                stroke="#dde4d8"
              />
              <text x="8" y={255 - ((n - 1) / 29) * 220}>
                {n}
              </text>
            </g>
          ))}
          <path
            d={`M${40 + ((PROGRESSION.targetWeek - 1) / 25) * 580} 20V250`}
            stroke="#768d7b"
            strokeDasharray="4 5"
          />
          {result.curves.map((c) => (
            <polyline
              key={c.id}
              fill="none"
              stroke={c.color}
              strokeWidth={curve === c.id ? 4 : 2}
              opacity={curve === c.id ? 1 : 0.45}
              points={c.weekly
                .map(
                  (p) =>
                    `${40 + ((p.week - 1) / 25) * 580},${250 - ((p.level - 1) / 29) * 220}`,
                )
                .join(" ")}
            />
          ))}
          <circle
            cx={40 + ((week - 1) / 25) * 580}
            cy={250 - ((point.level - 1) / 29) * 220}
            r="6"
            fill={selected.color}
          />
          <text x="40" y="280">
            S1
          </text>
          <text x="485" y="280">
            S21
          </text>
          <text x="584" y="280">
            S26
          </text>
        </svg>
        <label className="lab-week">
          Explorer la semaine {week}
          <input
            type="range"
            min="1"
            max="26"
            value={week}
            onChange={(e) => Week(Number(e.target.value))}
          />
        </label>
        <div className="lab-metrics">
          <div>
            <strong>
              {point.level}
              <small>/30</small>
            </strong>
            <span>Niveau · S{week}</span>
          </div>
          <div>
            <strong>{format(point.xp)}</strong>
            <span>XP cumulés</span>
          </div>
          <div>
            <strong>+{format(point.gain)}</strong>
            <span>XP cette semaine</span>
          </div>
        </div>
        <p className="lab-footnote">
          La première semaine inclut l’import initial, s’il est activé. Chaque
          point correspond à la fin de la semaine.
        </p>
      </section>
      <section className="lab-recommendation">
        <span className="lab-kicker">RECOMMANDATION À VALIDER</span>
        <h2>8 000 XP, une base à discuter.</h2>
        <p>
          Courbe Équilibrée, exposant 1,6. Avec les hypothèses affichées, le
          profil équilibré{" "}
          {recommended.finalWeek
            ? `atteint le niveau 30 en semaine ${recommended.finalWeek} (${day(recommended.finalDay)})`
            : "n’atteint pas le niveau 30 sur les 26 semaines"}
          . L’objectif est proche de la semaine 21.
        </p>
        <p>
          <strong>Limite :</strong> les imports massifs avancent les niveaux. Un
          import avant toute quête peut débloquer plusieurs paliers avec le
          départage historique Gastronomie. Le plafond Culture évite sa
          domination, mais ne ralentit pas les XP globaux. Ce comportement doit
          être validé avant activation.
        </p>
      </section>
      <section className="lab-card">
        <div className="lab-section-heading">
          <span>LES SIX MOIS</span>
          <h2>
            {selected.name} · {result.profile.name}
          </h2>
        </div>
        <div className="lab-months">
          {selected.months.map((m) => (
            <div key={m.month}>
              <small>Mois {m.month}</small>
              <strong>
                {m.level}
                <small>/30</small>
              </strong>
              <span>{format(m.xp)} XP</span>
            </div>
          ))}
        </div>
        <h3>Les cinq évolutions</h3>
        <div
          className="lab-scroll"
          tabIndex={0}
          role="region"
          aria-label="Dates des évolutions"
        >
          <table>
            <thead>
              <tr>
                <th>Palier</th>
                <th>Date estimée</th>
                <th>Influence retenue</th>
              </tr>
            </thead>
            <tbody>
              {selected.evolutions.map((e) => (
                <tr key={e.level}>
                  <th>Niveau {e.level}</th>
                  <td>{day(e.day)}</td>
                  <td>
                    {e.score
                      ? e.score
                          .map(
                            (n, i) =>
                              `${["Gastro", "Snack", "Culture", "Vie locale"][i]} ${Math.round(n * 100)} %`,
                          )
                          .join(" · ")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lab-footnote">
          Dates conditionnelles aux hypothèses. Les noms et images des futurs
          avatars restent cachés. Aucune nouvelle illustration au niveau 30.
        </p>
        <h3>XP et influence sont distincts</h3>
        <div className="lab-influences">
          {cats.map((c, i) => (
            <div key={c}>
              <span>{c}</span>
              <meter
                min="0"
                max="1"
                value={unitTotal ? result.final.units[i] / unitTotal : 0}
              />
              <small>
                {unitTotal
                  ? Math.round((result.final.units[i] / unitTotal) * 100)
                  : 0}{" "}
                % · {format(result.final.categoryXP[i])} XP
              </small>
            </div>
          ))}
        </div>
        <p className="lab-footnote">
          Parts des unités de réalisation hors bonus, avant le mélange 70 %
          récent / 30 % historique et le regroupement Aventure → Culture. Maps :{" "}
          {format(result.final.mapsXP)} XP, contribution Culture distincte et
          plafonnée. {result.zeroXPExperiences} réalisation(s) à 0 XP après
          répétitions.
        </p>
      </section>
      <section className="lab-card">
        <div className="lab-section-heading">
          <span>HUIT FAÇONS DE VOYAGER</span>
          <h2>Comparer sans uniformiser.</h2>
        </div>
        <div
          className="lab-scroll"
          role="region"
          aria-label="Comparaison des huit profils"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                <th>Profil</th>
                <th>XP finaux</th>
                {PROGRESSION.curves.map((c) => (
                  <th key={c.id}>
                    {c.name}
                    <small>Niveau 30</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr
                  key={r.profile.id}
                  className={profile === r.profile.id ? "chosen" : ""}
                >
                  <th>
                    <button onClick={() => P(r.profile.id)}>
                      {r.profile.name}
                    </button>
                  </th>
                  <td>{format(r.final.xp)}</td>
                  {r.curves.map((c) => (
                    <td key={c.id}>
                      {c.finalWeek
                        ? `S${c.finalWeek}`
                        : `Niv. ${c.weekly.at(-1)!.level}`}
                      <small>{day(c.finalDay)}</small>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <footer>
        26 semaines fictives, graine {seed}. Aucun export Google, aucune API,
        aucune modification du carnet. <a href="./">Revenir à Gnouf</a>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Laboratory />);
