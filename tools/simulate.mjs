import { AVATARS } from "../src/avatar-config.ts";
// Outil de développement : uniquement des données fictives, aucune lecture IndexedDB.
import fs from "node:fs";
import { simulate } from "../src/simulation.ts";
import { GAME } from "../src/game-config.ts";
const file = process.argv.find((x) => x.startsWith("--config="))?.slice(9);
const scenarios = file
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : [
      { name: "Balades tranquilles", pace: 2, enrichment: 0.3, geography: 1 },
      { name: "Voyage équilibré", pace: 5, enrichment: 0.6, geography: 2 },
      {
        name: "Gastronomie et répétitions",
        pace: 7,
        repeat: 0.65,
        mix: [5, 1, 1, 3, 1],
        enrichment: 0.8,
        geography: 2,
      },
    ];
const results = scenarios.map((config) => simulate(config));
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const colors = ["#134a48", "#c16c31", "#8c558b"];
const maxXP = Math.max(
  ...results.flatMap((r) => r.timeline.map((t) => t.xp)),
  1,
);
const graph = (key, max) =>
  `<svg viewBox="0 0 760 260" role="img" aria-label="${key === "xp" ? "XP" : "Niveau"} par semaine"><path d="M35 10V230H750" fill="none" stroke="#9caeaa"/>${results.map((r, i) => `<polyline fill="none" stroke="${colors[i % 3]}" stroke-width="3" points="${r.timeline.map((t, j) => `${35 + (j * 710) / Math.max(1, r.timeline.length - 1)},${230 - (210 * t[key]) / max}`).join(" ")}"/>`).join("")}<text x="10" y="20">${max}</text><text x="35" y="255">Début</text><text x="670" y="255">Six mois</text></svg>`;
const html = `<!doctype html><meta charset="utf-8"><title>Gnouf — simulateur de progression</title><style>body{font:16px system-ui;max-width:980px;margin:40px auto;padding:20px;background:#fdfcf8;color:#143b3c}svg{width:100%;background:#eef3ed;border-radius:20px}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #ccd8cf;text-align:left;padding:9px}h2{margin-top:30px}small{color:#60746b}</style><h1>Six mois fictifs en Corée</h1><p>Données reproductibles, indépendantes du carnet personnel. Les seuils restent provisoires.</p><h2>Niveau</h2>${graph("level", 30)}<h2>XP cumulés</h2>${graph("xp", maxXP)}${results.map((r, i) => `<section><h2 style="color:${colors[i % 3]}">${escape(r.config.name)}</h2><p>Graine ${r.config.seed} · ${r.config.pace} expériences/semaine · ${Math.round(r.config.enrichment * 100)} % d’enrichissement · ${r.config.geography} lieux/semaine</p><p>${r.timeline.at(-1).xp} XP · niveau ${r.timeline.at(-1).level}</p><p>Évolutions potentielles (unités) : ${r.evolutions.units.map((n, i) => `${["Gastro", "Culture", "Aventure", "Snack", "Vie locale", "Aucune tendance"][i]} ${n}`).join(" · ")}</p><table><tr><th>Palier</th><th>Date</th><th>Avatar retenu</th><th>Influence brute</th><th>Influence par unités (retenue)</th><th>Influence racine</th></tr>${r.milestones.map((m) => `<tr><td>${m.level}</td><td>${m.day}</td><td>${escape(AVATARS.find((a) => a.id === m.avatar)?.name ?? m.avatar)}</td>${["raw", "units", "sqrt"].map((k) => `<td>${m.influences[k].map((x, i) => `${["Gastro", "Culture", "Aventure", "Snack", "Vie locale"][i]} ${Math.round(x * 100)} %`).join("<br>")}</td>`).join("")}</tr>`).join("")}</table></section>`).join("")}<h2>Comparaison des branches</h2>${results
  .map(
    (r) =>
      `<h3>${escape(r.config.name)}</h3>${Object.entries(r.avatarComparisons)
        .map(
          ([method, choices]) =>
            `<p>${method} : ${choices.map((c) => escape(AVATARS.find((a) => a.id === c.avatarId).name)).join(" → ")}</p>`,
        )
        .join("")}`,
  )
  .join(
    "",
  )}<p>Normalisation retenue : influence de réalisation hors bonus / base de difficulté, puis 70 % depuis le dernier palier et 30 % de l’historique actif. Les autres méthodes permettent de comparer le biais de difficulté. La géographie contribue au niveau, pas aux cinq influences.</p>`;
fs.mkdirSync("simulation-output", { recursive: true });
fs.writeFileSync("simulation-output/progression.html", html);
fs.writeFileSync(
  "simulation-output/scenarios.json",
  JSON.stringify(results, null, 2),
);
console.log(
  "Simulation : simulation-output/progression.html et scenarios.json",
);
