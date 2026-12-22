import { test, expect } from "@playwright/test";
import { seedGeography } from "./progression-fixtures.js";
import { memoryAction } from "./memory-actions.js";
import { setRating } from "./form-helpers.js";
test.use({ viewport: { width: 375, height: 812 } });
const origin = "http://127.0.0.1:4175/";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());

async function create(p, detailed = false) {
  await seedGeography(p, detailed ? 1300 : 300);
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
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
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
