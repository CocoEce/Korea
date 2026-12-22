import { setRating } from "./form-helpers.js";
import { test, expect } from "@playwright/test";
test("Sauvegarde fractionnée : partie absente et restauration complète avec photos", async ({
  page,
}) => {
  test.setTimeout(60000);
  const alerts = [];
  page.on("dialog", async (d) => {
    alerts.push(d.message());

    await d.accept();
  });
  await page.goto("http://127.0.0.1:4175/");
  await page
    .locator("nav")
    .getByRole("button", { name: "Quêtes", exact: true })
    .click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByText("Ajouter une expérience", { exact: true }).click();
  await page.getByLabel("Nom *").fill("Voyage fractionné");
  await page
    .locator("input[type=file]:not([capture])")
    .setInputFiles(["public/icon180.png", "public/icon192.png"]);
  await expect(
    page.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await page.locator("button.cta").click();
  await expect(page.locator(".memory")).toHaveCount(1);
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await page.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    const { exportParts } = await import("/src/backups.ts");
    await exportParts(await load(), 1);
  });
  await expect.poll(() => downloads.length).toBe(2);
  const files = await Promise.all(downloads.map((d) => d.path()));
  await page.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    const { exportParts } = await import("/src/backups.ts");
    await exportParts(await load(), 1);
  });
  await expect.poll(() => downloads.length).toBe(4);
  const other = await downloads[3].path();
  await page.getByLabel("Réglages", { exact: true }).click();
  await page
    .locator("input[type=file]:not([capture])")
    .setInputFiles([files[0]]);
  await expect
    .poll(() => alerts.some((x) => x.includes("manquantes")))
    .toBeTruthy();
  await expect(page.locator("fieldset")).toBeEnabled();
  await page
    .locator("input[type=file]:not([capture])")
    .setInputFiles([files[0], other]);
  await expect
    .poll(() => alerts.some((x) => x.includes("différentes")))
    .toBeTruthy();
  await expect(page.locator("fieldset")).toBeEnabled();
  await page.locator("input[type=file]:not([capture])").setInputFiles(files);
  await expect(
    page.getByRole("button", { name: "Profil", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Souvenirs", exact: true }).click();
  await expect(page.locator(".memory")).toHaveCount(1);
  await page.getByText("Galerie", { exact: true }).click();
  await expect(page.locator(".gallery .thumbPhoto")).toHaveCount(2);
});
test("Corbeille récupérable et comparateur", async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:4175/");
  for (const name of ["Premier voyage", "Deuxième voyage"]) {
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByText("Ajouter une expérience", { exact: true }).click();
    await page.getByLabel("Nom *").fill(name);
    await setRating(page, 0);
    await page.locator("button.cta").click();
  }
  await page.getByRole("button", { name: "Comparer", exact: true }).click();
  await expect(page.locator(".compare-grid section")).toHaveCount(2);
  await page.getByText("Journal", { exact: true }).click();
  await page
    .locator(".memory")
    .first()
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(page.locator(".memory")).toHaveCount(1);
  await page.getByLabel("Réglages", { exact: true }).click();
  await page.getByText("Corbeille · 1 souvenirs", { exact: true }).click();
  await page.getByRole("button", { name: "Restaurer le souvenir" }).click();
  await page.getByRole("button", { name: "Souvenirs", exact: true }).click();
  await expect(page.locator(".memory")).toHaveCount(2);
});

test("Erreur de stockage : formulaire conservé et validation ultérieure sans doublon", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:4175/");
  await page
    .locator("nav")
    .getByRole("button", { name: "Quêtes", exact: true })
    .click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByText("Ajouter une expérience", { exact: true }).click();
  await page.getByLabel("Nom *").fill("Saisie protégée");
  await expect(
    page.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await page.evaluate(() => {
    window.failSave = true;
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "app" && window.failSave)
        throw new DOMException("Stockage plein", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  const error = page.waitForEvent("dialog");
  await page.locator("button.cta").click();
  await error;
  await expect(page.getByLabel("Nom *")).toHaveValue("Saisie protégée");
  await page.evaluate(() => (window.failSave = false));
  await page.locator("button.cta").click();
  await expect(page.locator(".memory")).toHaveCount(1);
});
test("Restauration interrompue : transaction annulée sans perdre les photos actuelles", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:4175/");
  await page
    .locator("nav")
    .getByRole("button", { name: "Quêtes", exact: true })
    .click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByText("Ajouter une expérience", { exact: true }).click();
  await page.getByLabel("Nom *").fill("Photo protégée");
  await page
    .locator("input[type=file]:not([capture])")
    .setInputFiles("public/icon180.png");
  await expect(
    page.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await page.locator("button.cta").click();
  await page.getByLabel("Réglages", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Exporter ma sauvegarde", { exact: true }).click();
  const file = await (await download).path();
  await expect(page.locator("fieldset")).toBeEnabled();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "app") throw new Error("Interruption simulée");
      return original.apply(this, args);
    };
  });
  const bytes = Array.from((await import("node:fs")).readFileSync(file));
  const failure = await page.evaluate(async (bytes) => {
    const { load } = await import("/src/store.ts");
    const { prepareRestore, applyPrepared, discardPrepared } =
      await import("/src/backups.ts");
    const d = await load();
    const p = await prepareRestore(
      [new File([new Uint8Array(bytes)], "restore.zip")],
      d,
    );
    try {
      await applyPrepared(d, p);
      return "Aucune erreur";
    } catch (e) {
      return String(e);
    } finally {
      await discardPrepared(p);
    }
  }, bytes);
  expect(failure).toContain("Interruption simulée");
  await page.reload();
  await page.getByRole("button", { name: "Souvenirs", exact: true }).click();
  await expect(page.locator(".memory")).toHaveCount(1);
  await expect(page.locator(".memory img")).toBeVisible();
});

test("Difficultés réellement enregistrées, statistiques et animation non rejouée", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:4175/");
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByText("Ajouter une expérience", { exact: true }).click();
    await page.getByLabel("Nom *").fill("Difficulté " + i);
    await page
      .locator("form")
      .getByLabel(/Difficulté/)
      .selectOption(String(i));
    await page.locator("button.cta").click();
    await expect(page.locator(".memory")).toHaveCount(i + 1);
    if (i === 1) {
      await expect(page.locator(".level-reward")).toBeVisible();
      await expect(page.locator(".level-reward")).toHaveCSS(
        "animation-name",
        "none",
      );
    }
  }
  const values = await page.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    return (await load()).visits.map((v) => v.base);
  });
  expect(values).toEqual([10, 20, 40, 80, 120]);
  await page.reload();
  await expect(page.locator(".level-reward")).toHaveCount(0);
  await page.getByRole("button", { name: "Profil", exact: true }).click();
  await page.getByRole("button", { name: /Statistiques/ }).click();
  await expect(page.locator(".stats-grid")).toContainText("5");
});
