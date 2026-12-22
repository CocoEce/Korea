import fs from "node:fs";
import { compareProgression } from "../src/progression-simulation.ts";
const results = compareProgression();
const rows = results.map(
  (r) =>
    `| ${r.profile.name} | ${r.final.questXP} | ${r.final.mapsXP} | ${r.curves.map((c) => (c.finalWeek ? `S${c.finalWeek} (${c.finalDay})` : `Niveau ${c.weekly.at(-1).level} à S26`)).join(" | ")} |`,
);
const report = `# Comparaison interne — Simulation fictive reproductible\n\nDépart hypothétique ${results[0].start}, 26 semaines, graine 42, import initial 193 lieux uniques. Aucun accès au carnet ni à Google.\n\n| Profil | XP quêtes | XP Maps | Ancienne 528 | Douce 7000 | Équilibrée 8000 | Longue 10000 |\n| --- | ---: | ---: | --- | --- | --- | --- |\n${rows.join("\n")}\n\nLes courbes partagent exactement le même flux d’événements par profil. Les bonus et répétitions utilisent les règles actives du Lot 5B. L’influence Maps simulée vaut 0,05 unité par lieu, plafonnée à 10 % des unités de quêtes par fenêtre. La courbe Longue est active dans le carnet local ; cet outil ne lit ni ne modifie les données du carnet.\n`;
fs.mkdirSync("simulation-output", { recursive: true });
fs.writeFileSync(
  "simulation-output/lot4-results.json",
  JSON.stringify({ fictional: true, version: 1, results }, null, 2),
);
fs.writeFileSync("simulation-output/lot4-summary.md", report);
console.log(report);
