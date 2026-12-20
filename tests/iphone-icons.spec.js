import { test, expect } from "@playwright/test";
import fs from "node:fs";
test.use({ viewport: { width: 375, height: 812 } });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const data = (p) =>
  p.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    return load();
  });
const panel = (p) => p.locator(".iphone-icons");
async function openIcons(p) {
  await nav(p, "Profil");
  await panel(p).getByText("Icône iPhone", { exact: true }).click();
}
async function savePNG(p) {
  const event = p.waitForEvent("download");
  await panel(p)
    .getByRole("link", { name: "Enregistrer l’icône", exact: true })
    .click();
  return fs.readFileSync(await (await event).path());
}

test("Icône actuelle et historique : futur caché, téléchargement exact, XP et données inchangés", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.goto("http://127.0.0.1:4175/");
  await openIcons(p);
  await expect(
    panel(p).getByAltText("Icône iPhone de Tourisgnouf", { exact: true }),
  ).toBeVisible();
  await expect(panel(p)).not.toContainText("Bibimgnouf");
  await expect(panel(p).getByText(/Mes icônes obtenues/)).toHaveCount(0);
  const original = await data(p);
  expect(
    (await savePNG(p)).equals(fs.readFileSync("public/icons/tourisgnouf.png")),
  ).toBeTruthy();
  expect(await data(p)).toEqual(original);
  await nav(p, "Quêtes");
  await p.getByText("Ajouter", { exact: true }).click();
  await p.getByText("Ajouter une expérience", { exact: true }).click();
  await p
    .getByLabel("Nom *", { exact: true })
    .fill("Souvenir fictif pour icône");
  await p
    .locator(".experience-form")
    .getByLabel(/Difficulté/)
    .selectOption("4");
  await p
    .locator(".experience-form input[type=file]")
    .setInputFiles("public/icon180.png");
  await expect(
    p.getByText("Brouillon enregistré sur cet appareil", { exact: true }),
  ).toBeVisible();
  await p.locator(".experience-form button.cta").click();
  await expect(p.locator(".memory")).toHaveCount(1);
  await openIcons(p);
  await expect(
    panel(p).getByAltText("Icône iPhone de Bibimgnouf", { exact: true }),
  ).toBeVisible();
  await expect(panel(p)).not.toContainText("Bulgognouf");
  await expect(panel(p)).not.toContainText("Peperognouf");
  const before = await data(p);
  expect(
    (await savePNG(p)).equals(
      fs.readFileSync("public/icons/level-06-gastronomie.png"),
    ),
  ).toBeTruthy();
  expect(await data(p)).toEqual(before);
  await p.reload();
  await openIcons(p);
  await expect(
    panel(p).getByAltText("Icône iPhone de Bibimgnouf", { exact: true }),
  ).toBeVisible();
  await panel(p).getByText("Mes icônes obtenues · 2", { exact: true }).click();
  await expect(panel(p).locator(".iphone-icon-collection button")).toHaveCount(
    2,
  );
  await panel(p)
    .getByRole("button", { name: "Icône Tourisgnouf", exact: true })
    .click();
  expect(
    (await savePNG(p)).equals(fs.readFileSync("public/icons/tourisgnouf.png")),
  ).toBeTruthy();
  expect(await data(p)).toEqual(before);
  await panel(p)
    .getByText("À propos de Raccourcis iOS", { exact: true })
    .click();
  await expect(panel(p)).toContainText("n’est pas encore validée sur iPhone");
  await expect(
    panel(p).locator(
      'a[href^="webapp:"], a[href^="shortcuts:"], a[href^="https:"]',
    ),
  ).toHaveCount(0);
  await nav(p, "Souvenirs");
  await expect(p.locator(".memory img")).toBeVisible();
  await p.locator(".gear").click();
  const exported = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const backup = await (await exported).path();
  await expect(
    p.getByText("Derniers exports générés · 1", { exact: true }),
  ).toBeVisible();
  await nav(p, "Souvenirs");
  await p
    .locator(".memory")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await openIcons(p);
  await expect(
    panel(p).getByAltText("Icône iPhone de Tourisgnouf", { exact: true }),
  ).toBeVisible();
  await panel(p).getByText("Mes icônes obtenues · 2", { exact: true }).click();
  await expect(
    panel(p).getByRole("button", { name: "Icône Bibimgnouf", exact: true }),
  ).toBeVisible();
  await p.locator(".gear").click();
  await p.locator("input[type=file]").setInputFiles(backup);
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  await panel(p).getByText("Icône iPhone", { exact: true }).click();
  await expect(
    panel(p).getByAltText("Icône iPhone de Bibimgnouf", { exact: true }),
  ).toBeVisible();
  const restored = await data(p);
  expect(restored.avatarChoices).toEqual(before.avatarChoices);
  expect(restored.visits[0].id).toBe(before.visits[0].id);
  expect(restored.visits[0].photos).toEqual(before.visits[0].photos);
});

test("Les 21 icônes en cache sous /Korea/ : téléchargement et image hors ligne", async ({
  page: p,
  context,
}) => {
  await p.goto("http://127.0.0.1:4174/Korea/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  const sizes = await p.evaluate(async () => {
    const bank = await (await fetch("./icons.json")).json();
    return Promise.all(
      bank.icons.map(async (icon) => {
        const img = new Image();
        img.src = "./" + icon.icon;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }),
    );
  });
  expect(sizes).toHaveLength(21);
  expect(sizes.every(([w, h]) => w === 512 && h === 512)).toBeTruthy();
  await openIcons(p);
  expect(
    (await savePNG(p)).equals(fs.readFileSync("public/icons/tourisgnouf.png")),
  ).toBeTruthy();
  const event = p.waitForEvent("popup");
  await panel(p)
    .getByRole("link", { name: "Ouvrir l’image", exact: true })
    .click();
  const popup = await event;
  await expect(popup).toHaveURL(/^blob:/);
  await expect
    .poll(() => popup.locator("img").evaluate((img) => img.naturalWidth))
    .toBe(512);
  await expect(popup.locator("main")).toHaveCount(0);
  expect(p.url()).toBe("http://127.0.0.1:4174/Korea/");
  await popup.close();
});

test("Partage fichier préparé, annulation et repli téléchargement sans navigation", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    window.iconShares = [];
    window.iconShareFailure = "cancel";
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: ({ files }) => files?.[0]?.type === "image/png",
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ files, title }) => {
        window.iconShares.push({
          name: files[0].name,
          type: files[0].type,
          size: files[0].size,
          title,
        });
        if (window.iconShareFailure === "cancel")
          throw new DOMException("Annulé", "AbortError");
        if (window.iconShareFailure === "fail") throw new Error("Échec simulé");
      },
    });
  });
  await p.goto("http://127.0.0.1:4175/");
  await openIcons(p);
  const before = await data(p);
  await panel(p)
    .getByRole("button", { name: "Enregistrer l’icône", exact: true })
    .click();
  await expect(panel(p).getByRole("alert")).toHaveCount(0);
  expect(await p.evaluate(() => window.iconShares[0])).toMatchObject({
    name: "Gnouf-tourisgnouf.png",
    type: "image/png",
    size: fs.statSync("public/icons/tourisgnouf.png").size,
  });
  await p.evaluate(() => (window.iconShareFailure = "fail"));
  await panel(p)
    .getByRole("button", { name: "Enregistrer l’icône", exact: true })
    .click();
  await expect(
    panel(p).getByRole("link", { name: "Télécharger le PNG", exact: true }),
  ).toBeVisible();
  const event = p.waitForEvent("download");
  await panel(p)
    .getByRole("link", { name: "Télécharger le PNG", exact: true })
    .click();
  expect(
    fs
      .readFileSync(await (await event).path())
      .equals(fs.readFileSync("public/icons/tourisgnouf.png")),
  ).toBeTruthy();
  await p.evaluate(() => (window.iconShareFailure = ""));
  await panel(p)
    .getByRole("button", { name: "Enregistrer l’icône", exact: true })
    .click();
  await expect(panel(p).getByRole("status")).toContainText("Vérifie");
  expect(await data(p)).toEqual(before);
});
