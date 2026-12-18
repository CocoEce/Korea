import { test, expect } from "@playwright/test";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: process.env.CHROME
    ? {
        executablePath: process.env.CHROME || undefined,
        args: ["--no-sandbox", "--disable-gpu"],
      }
    : {},
});
test("Parcours complet de voyage", async ({ page: p, context }, info) => {
  const click = (t) => p.getByText(t, { exact: true }).first().click(),
    snap = async (n) => {
      await p.waitForTimeout(600);
      await p.screenshot({ path: info.outputPath(n + ".png") });
    };
  p.on("dialog", (d) => d.accept());
  await p.goto("http://127.0.0.1:4173/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  await click("Profil");
  await snap("profil");
  await click("Quêtes");
  await snap("quetes");
  await click("Snack");
  await snap("snack");
  await click("Ajouter");
  await click("Ajouter une expérience");
  await p.getByLabel("Nom *").fill("Melon à Busan");
  await p.getByLabel("Lieu ·").fill("Busan");
  await p.getByLabel("Note sur").fill("0");
  await p.getByLabel("Souvenir ·").fill("Test");
  await p
    .locator("input[type=file]")
    .setInputFiles(["public/icon180.png", "public/icon192.png"]);
  await p.locator(".thumbPhoto").first().scrollIntoViewIfNeeded()
  await expect(p.locator(".photos img")).toHaveCount(2);
  await p.locator("button.cta").click();
  await click("Profil");
  await expect(p.getByText("36 XP", { exact: true })).toBeVisible();
  await p.locator(".gear").click();
  let promise = p.waitForEvent("download");
  await click("Exporter ma sauvegarde");
  let file = await (await promise).path();
  await p.reload();
  await click("Snack");
  await click("Expériences");
  await click("Melon à Busan");
  await click("Ajouter un souvenir");
  await p.locator("button.cta").click();
  await click("Melon à Busan");
  await click("Supprimer la quête");
  await click("Profil");
  await expect(p.getByText("0 XP", { exact: true })).toBeVisible();
  await p.locator(".gear").click();
  await p.locator("input[type=file]").setInputFiles(file);
  await expect(p.getByText("36 XP", { exact: true })).toBeVisible();
  await click("Quêtes");
  await click("Expériences");
  await click("Melon à Busan");
  await p.locator(".thumbPhoto").first().scrollIntoViewIfNeeded()
  await expect(p.locator(".photos img")).toHaveCount(2);
});
test("Sous-chemin, démarrage hors ligne et saisie sur 320 px", async ({
  page: p,
  context,
}) => {
  await p.setViewportSize({ width: 320, height: 640 });
  await p.goto("http://127.0.0.1:4174/gnouf/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await context.setOffline(true);
  const t = await context.newPage();
  await t.setViewportSize({ width: 320, height: 640 });
  await t.goto(p.url());
  const click = (x) => t.getByText(x, { exact: true }).first().click();
  await click("Ajouter");
  await click("Ajouter une expérience");
  await t.getByLabel("Nom *").fill("Test");
  await t.locator("input[type=date]").fill("2025-01-20");
  expect(await t.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  t.once("dialog", (d) => d.dismiss());
  await click("Profil");
  await expect(t.getByLabel("Nom *")).toHaveValue("Test");
  await t.locator("button.cta").click();
  await click("Test");
  await click("Modifier la quête");
  await t.getByLabel("Nom *").fill("Modifié");
  await t.locator("button.cta").click();
  await click("Modifié");
  await click("Ajouter un souvenir");
  await t.locator("button.cta").click();
  await click("Modifié");
  const del = t.getByText("Supprimer", { exact: true });
  await expect(del).toHaveCount(2);
  t.once("dialog", (d) => d.accept());
  await del.first().click();
  await expect(del).toHaveCount(1);
});
import fs from "node:fs";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
const cat = JSON.parse(fs.readFileSync("public/catalogue.json"));
test("Import invalide, image absente, interruption après effacement", async ({
  page: p,
}) => {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const messages = [];
  p.on("dialog", async (d) => {
    messages.push(d.message());
    await d.accept();
  });
  await p.goto("http://127.0.0.1:4173/");
  await click("Ajouter");
  await click("Ajouter une expérience");
  await p.getByLabel("Nom *").fill("Original");
  await p.locator("input[type=file]").setInputFiles("public/icon180.png");
  await p.locator(".thumbPhoto").first().scrollIntoViewIfNeeded()
  await expect(p.locator(".photos img")).toHaveCount(1);
  await p.locator("button.cta").click();
  await click("Original");
  await p.locator(".gear").click();
  const send = (buffer) =>
    p
      .locator("input[type=file]")
      .setInputFiles({
        name: "save.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(buffer),
      });
  await send("invalide");
  await expect.poll(() => messages.length).toBe(1);
  const zip = async (visits) => {
    const z = new ZipWriter(new Uint8ArrayWriter(), {
      level: 0,
      useWebWorkers: false,
    });
    await z.add(
      "gnouf.json",
      new TextReader(
        JSON.stringify({
          version: 1,
          format: 1,
          quests: cat.items,
          visits,
          stars: [],
          hidden: [],
          changed: 1,
          backup: 0,
          since: 0,
        }),
      ),
    );
    return z.close();
  };
  await send(
    await zip([
      {
        q: cat.items[0].id,
        id: "v",
        base: 40,
        day: "2025-03-01",
        time: 123456,
        rating: 20,
        photos: ["p"],
        loc: "",
        note: "",
      },
    ]),
  );
  await expect.poll(() => messages.length).toBe(2);
  expect(messages.every((m) => m.includes("invalide"))).toBeTruthy();
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args);
      if (this.name === "app") this.transaction.abort();
      return req;
    };
  });
  await send(await zip([]));
  await expect.poll(() => messages.length).toBe(4);
  expect(messages[3]).toContain("interrompue");
  await p.reload();
  await click("Expériences");
  await click("Original");
  await p.locator(".thumbPhoto").first().scrollIntoViewIfNeeded()
  await expect(p.locator(".photos img")).toHaveCount(1);
});
test.describe("Catalogue", () => {
  test.use({ serviceWorkers: "block" });
  test("Réponse tardive pendant la saisie", async ({ page: p }) => {
    let release;
    const waiting = new Promise((r) => (release = r));
    await p.route("**/catalogue.json", async (route) => {
      await waiting;
      await route.fulfill({ json: { ...cat, version: 2 } });
    });
    await p.goto("http://127.0.0.1:4173/");
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    await click("Ajouter");
    await click("Ajouter une expérience");
    await p.getByLabel("Nom *").fill("Original");
    const response = p.waitForResponse("**/catalogue.json");
    release();
    await response;
    await expect(p.getByLabel("Nom *")).toHaveValue("Original");
    await p.locator("button.cta").click();
    await click("Original");
    await p.locator(".gear").click();
    await expect(p.getByText(/Catalogue v2/).first()).toBeVisible();
    await p.reload();
    await click("Expériences");
    await click("Original");
  });
});
