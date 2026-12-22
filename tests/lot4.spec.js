import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { memoryAction } from "./memory-actions.js";
import { setRating } from "./form-helpers.js";
test.use({ viewport: { width: 375, height: 812 } });
const origin = "http://127.0.0.1:4175/";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());

test("Laboratoire indépendant : quatre courbes, huit profils, export et aucun stockage personnel", async ({
  page: p,
}, info) => {
  const external = [];
  p.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:") &&
      !r.url().startsWith("data:") &&
      !r.url().startsWith("blob:")
    )
      external.push(r.url());
  });
  await p.goto(origin + "progression.html");
  await expect(p.locator(".lab-status")).toContainText("528 XP");
  await expect(p.locator(".lab-legend button")).toHaveCount(4);
  await expect(
    p.getByLabel("Comparaison des huit profils").locator("tbody tr"),
  ).toHaveCount(8);
  await expect(p.locator(".lab-metrics strong").first()).toHaveText("30/30");
  await p
    .locator(".lab-card")
    .nth(1)
    .screenshot({ path: info.outputPath("courbes-progression.png") });
  await p.getByLabel("Profil de voyage").selectOption("maps");
  await expect(p.locator(".lab-recommendation")).toContainText("semaine 21");
  await p.getByLabel("Explorer la semaine").press("Home");
  for (let i = 1; i < 10; i++)
    await p.getByLabel("Explorer la semaine").press("ArrowRight");
  await expect(p.locator(".lab-metrics strong").first()).toHaveText("30/30");
  await p
    .getByLabel("Import initial de 193 lieux uniques (+1 930 XP)")
    .uncheck();
  await expect(p.locator(".lab-metrics strong").first()).not.toHaveText(
    "30/30",
  );
  const downloaded = p.waitForEvent("download");
  await button(p, "Exporter JSON").click();
  const json = JSON.parse(
    fs.readFileSync(await (await downloaded).path(), "utf8"),
  );
  expect(json.fictional).toBe(true);
  expect(json.results).toHaveLength(8);
  expect(json.results[0].initialMaps).toBe(0);
  expect(JSON.stringify(json)).not.toContain("avatarId");
  expect(
    await p.evaluate(async () =>
      (await indexedDB.databases()).map((d) => d.name),
    ),
  ).toEqual([]);
  expect(external).toEqual([]);
  await p.setViewportSize({ width: 320, height: 568 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await p.getByLabel("Profil de voyage").selectOption("balanced");
  await p.getByLabel("Import initial de 193 lieux uniques (+1 930 XP)").check();
  await p
    .getByLabel("Comparaison des huit profils")
    .screenshot({ path: info.outputPath("profils-progression.png") });
});

async function create(p, detailed = false) {
  await nav(p, "Quêtes");
  await button(p, "Ajouter").click();
  await p.getByText("Ajouter une expérience", { exact: true }).click();
  await p.getByLabel("Nom *", { exact: true }).fill("Évolution fictive");
  await p.getByLabel("Difficulté", { exact: true }).selectOption("4");
  if (detailed) {
    await p
      .getByLabel("Choisir des photos", { exact: true })
      .setInputFiles("public/icon180.png");
    await expect(p.locator(".photos .thumbPhoto")).toHaveCount(1);
    await setRating(p, 20);
    await p.getByText("Détails du souvenir", { exact: true }).click();
    await p
      .getByLabel("Souvenir · +10 %", { exact: true })
      .fill("Récit fictif");
  }
  await p.locator(".experience-form button.cta").click();
  await expect(p.locator(".memory")).toHaveCount(1);
}
test("Évolution acquise : révélation, rétrogradation, restauration et rechargement sans répétition", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto(origin);
  await create(p);
  await expect(p.locator(".evolution-reveal")).toHaveAttribute(
    "data-avatar",
    "level-06-gastronomie",
  );
  await expect(p.locator(".evolution-stage img")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(p.locator(".evolution-caption")).toContainText("Bibimgnouf");
  await expect(p.locator(".evolution-caption")).not.toContainText("Bulgognouf");
  const choices = (await state(p)).avatarChoices;
  await button(p, "Fermer la révélation").click();
  await memoryAction(p, "Supprimer");
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  await nav(p, "Réglages");
  await p.getByText("Corbeille · 1 souvenirs", { exact: true }).click();
  await button(p, "Restaurer le souvenir").click();
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
  expect((await state(p)).avatarChoices).toEqual(choices);
  await p.reload();
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
});
test("Multi-paliers : révélations ordonnées, fermeture et avatar actif inchangé", async ({
  page: p,
}) => {
  await p.goto(origin);
  await create(p, true);
  await expect(p.locator(".evolution-reveal")).toHaveAttribute(
    "data-avatar",
    "level-06-gastronomie",
  );
  await button(p, "Fermer la révélation").click();
  await expect(p.locator(".evolution-reveal")).toHaveAttribute(
    "data-avatar",
    "level-11-gastronomie",
  );
  await button(p, "Fermer la révélation").click();
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Bulgognouf");
  await p.reload();
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
});
test("Atelier compilé sous /Korea/ disponible hors connexion et sans nouvelle base", async ({
  page: p,
  context,
}) => {
  await p.goto("http://127.0.0.1:4174/Korea/");
  await nav(p, "Réglages");
  await expect(
    p.getByText("Mode hors ligne prêt", { exact: true }),
  ).toBeVisible();
  const before = await p.evaluate(async () =>
    (await indexedDB.databases()).map((d) => d.name),
  );
  await p.goto("http://127.0.0.1:4174/Korea/progression.html");
  await expect(p.getByRole("heading", { level: 1 })).toContainText("Six mois");
  await context.setOffline(true);
  await p.reload();
  await expect(p.locator(".lab-legend button")).toHaveCount(4);
  await p.getByLabel("Profil de voyage").selectOption("snack");
  expect(
    await p.evaluate(async () =>
      (await indexedDB.databases()).map((d) => d.name),
    ),
  ).toEqual(before);
  await p.getByRole("link", { name: "Revenir à Gnouf", exact: true }).click();
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
});
