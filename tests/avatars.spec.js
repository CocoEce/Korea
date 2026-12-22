import { memoryAction } from "./memory-actions.js";
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { seedGeography } from "./progression-fixtures.js";
test.use({ viewport: { width: 375, height: 812 } });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
test("Avatar obtenu : palier 6, rétrogradation, restauration et choix conservé après reload", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("http://127.0.0.1:4175/");
  await seedGeography(p);
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  await expect(p.locator(".avatar-history")).toHaveCount(0);
  await nav(p, "Quêtes");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  await p.getByText("Ajouter une expérience", { exact: true }).click();
  await p.getByLabel("Nom *", { exact: true }).fill("Plat fictif pour avatar");
  await p
    .locator(".experience-form")
    .getByLabel(/Difficulté/)
    .selectOption("4");
  await p.locator(".experience-form button.cta").click();
  await expect(p.locator(".memory")).toHaveCount(1);
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  await expect(p.locator(".avatar-breathe")).toHaveCSS(
    "animation-name",
    "none",
  );
  await p.getByRole("button", { name: /Évolutions/ }).click();
  await expect(p.locator(".avatar-history figure")).toHaveCount(2);
  await expect(p.locator(".avatar-history")).not.toContainText("Bulgognouf");
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  const choices = await p.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    return (await load()).avatarChoices;
  });
  await p.reload();
  await expect(p.locator(".level-reward")).toHaveCount(0);
  await nav(p, "Souvenirs");
  await memoryAction(p, "Supprimer");
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  await p.locator(".gear").click();
  await p.getByText("Corbeille · 1 souvenirs", { exact: true }).click();
  await p
    .getByRole("button", { name: "Restaurer le souvenir", exact: true })
    .click();
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  await p.getByRole("button", { name: /Évolutions/ }).click();
  await p
    .locator("figure")
    .filter({ hasText: "Bibimgnouf" })
    .getByRole("button", { name: "Utiliser cet avatar", exact: true })
    .click();
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  expect(
    await p.evaluate(async () => {
      const { load } = await import("/src/store.ts");
      return (await load()).avatarChoices;
    }),
  ).toEqual(choices);
});

test("Les 21 avatars se décodent sous un sous-chemin et restent disponibles hors ligne", async ({
  page: p,
  context,
}) => {
  await p.goto("http://127.0.0.1:4174/Korea/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  const sizes = await p.evaluate(async () => {
    const bank = await (await fetch("./avatars.json")).json();
    return Promise.all(
      bank.avatars.map(async (a) => {
        const im = new Image();
        im.src = "./" + a.image;
        await im.decode();
        return [im.naturalWidth, im.naturalHeight];
      }),
    );
  });
  expect(sizes).toHaveLength(21);
  expect(sizes.every(([w, h]) => w === 768 && h === 1024)).toBeTruthy();
  await nav(p, "Profil");
  await expect(p.locator(".room img")).toBeVisible();
});

test("Récupération locale après import : état précédent, photos et avatars conservés", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.goto("http://127.0.0.1:4175/");
  async function add(name) {
    await nav(p, "Quêtes");
    await p.getByRole("button", { name: "Ajouter", exact: true }).click();
    await p.getByText("Ajouter une expérience", { exact: true }).click();
    await p.getByLabel("Nom *", { exact: true }).fill(name);
    await p
      .locator(".experience-form input[type=file]:not([capture])")
      .setInputFiles("public/icon180.png");
    await expect(
      p.getByText("Brouillon enregistré sur cet appareil", { exact: true }),
    ).toBeVisible();
    await p.locator(".experience-form button.cta").click();
  }
  await add("Souvenir A fictif");
  await p.locator(".gear").click();
  const event = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const file = await (await event).path();
  await expect(
    p.getByText("Derniers exports générés · 1", { exact: true }),
  ).toBeVisible();
  await add("Souvenir B fictif");
  await expect(p.locator(".memory")).toHaveCount(2);
  await p.locator(".gear").click();
  await p.locator("input[type=file]:not([capture])").setInputFiles(file);
  await expect(p.locator(".avatar-name")).toBeVisible();
  await nav(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(1);
  await p.locator(".gear").click();
  await p
    .getByText("Points de récupération locaux · 1/3", { exact: true })
    .click();
  await p
    .getByRole("button", { name: "Revenir à ce point", exact: true })
    .click();
  await nav(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(2);
  await expect(p.locator(".memory img")).toHaveCount(2);
  expect(
    await p.evaluate(async () => {
      const { images } = await import("/src/store.ts");
      return images.count();
    }),
  ).toBe(2);
});
