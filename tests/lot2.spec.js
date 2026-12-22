import { test, expect } from "@playwright/test";
import { setRating } from "./form-helpers.js";
import fs from "node:fs";
test.use({ viewport: { width: 375, height: 812 } });
const url = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());
async function create(p, name, experience = true) {
  await nav(p, "Quêtes");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  await p
    .getByText(experience ? "Ajouter une expérience" : "Créer une quête", {
      exact: true,
    })
    .click();
  await p.getByLabel("Nom *", { exact: true }).fill(name);
}
const finish = (p) => p.locator(".experience-form button.cta").click();
const openDrafts = (p) =>
  p.getByRole("button", { name: /^Brouillons \(/ }).click();
test("Quêtes compactes : catégories en une ligne, ajout minimal, compteur et détails facultatifs", async ({
  page: p,
}, info) => {
  await p.goto(url);
  await create(p, "Quête fictive du Lot 2", false);
  await expect(p.getByLabel("Difficulté", { exact: true })).not.toBeVisible();
  await finish(p);
  const d = await state(p),
    q = d.quests.find((q) => q.name === "Quête fictive du Lot 2");
  expect(q.d).toBe(1);
  expect(q.addedAt).toBeGreaterThan(0);
  expect(d.visits).toHaveLength(0);
  await expect(p.locator(".quest-list .tick")).toHaveCount(6);
  await expect(p.locator(".quest-categories button")).toHaveCount(5);
  const ys = await p
    .locator(".quest-categories button")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().y));
  expect(new Set(ys).size).toBe(1);
  await p.screenshot({
    path: info.outputPath("quetes-compactes.png"),
    animations: "disabled",
  });
  await p.setViewportSize({ width: 320, height: 568 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const targets = await p
    .locator(".quest-list .tick,.quest-bookmark")
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44;
      }),
    );
  expect(targets.every(Boolean)).toBe(true);
});
test("Aperçu d’enrichissement réel, note zéro, absence de double gain et répétition depuis Souvenirs", async ({
  page: p,
}, info) => {
  await p.goto(url);
  await create(p, "Expérience fictive XP");
  await p.getByLabel("Difficulté", { exact: true }).selectOption("2");
  await finish(p);
  await p
    .locator(".memory")
    .getByRole("button", { name: "Modifier", exact: true })
    .click();
  await p
    .getByLabel("Choisir des photos", { exact: true })
    .setInputFiles("public/icon180.png");
  await expect(p.locator(".experience-xp strong")).toHaveText("+12 XP");
  await expect(p.locator(".experience-xp summary small")).toHaveText(
    "Total : 52 XP",
  );
  await setRating(p, 0);
  await expect(p.locator(".experience-xp strong")).toHaveText("+20 XP");
  await p.getByRole("button", { name: "Sans note", exact: true }).click();
  await expect(p.locator(".experience-xp strong")).toHaveText("+12 XP");
  await p.locator(".experience-xp summary").click();
  await p.screenshot({
    path: info.outputPath("experience-enrichissement.png"),
    animations: "disabled",
  });
  await finish(p);
  let d = await state(p);
  expect(d.visits).toHaveLength(1);
  await p
    .locator(".memory")
    .getByRole("button", { name: "Modifier", exact: true })
    .click();
  await expect(p.locator(".experience-xp strong")).toHaveText("0 XP");
  await finish(p);
  await p
    .getByRole("button", { name: "Revivre Expérience fictive XP", exact: true })
    .click();
  await expect(p.locator(".experience-xp strong")).toHaveText("+20 XP");
  await finish(p);
  d = await state(p);
  expect(d.visits).toHaveLength(2);
  expect(d.visits.map((v) => v.ordinal)).toEqual([1, 2]);
  expect(d.events.reduce((n, e) => n + e.delta, 0)).toBe(72);
});
test("Sélection photo partiellement illisible : succès gardés, échec explicite et brouillon durable sans XP", async ({
  page: p,
}) => {
  await p.goto(url);
  await p.evaluate(async () => {
    // Use the application's actual module URL, including Vite's HMR version.
    const url = performance
      .getEntriesByType("resource")
      .find((e) => new URL(e.name).pathname === "/src/store.ts").name;
    const { db, app } = await import(url);
    const original = app.put.bind(app);
    window.delayDraftOnce = true;
    app.put = function (...args) {
      if (window.delayDraftOnce) {
        window.delayDraftOnce = false;
        return db.constructor
          .waitFor(
            new Promise((resolve) => {
              window.releaseDraft = resolve;
              window.draftWriting = true;
            }),
          )
          .then(() => original(...args));
      }
      return original(...args);
    };
  });
  await create(p, "Photos fictives");
  await expect.poll(() => p.evaluate(() => !!window.draftWriting)).toBe(true);
  await expect(p.locator('input[capture="environment"]')).toHaveCount(1);
  await expect(p.getByLabel("Choisir des photos")).toHaveAttribute(
    "multiple",
    "",
  );
  await p.getByLabel("Choisir des photos").setInputFiles([
    {
      name: "valide.png",
      mimeType: "image/png",
      buffer: fs.readFileSync("public/icon180.png"),
    },
    {
      name: "corrompu.heic",
      mimeType: "image/heic",
      buffer: Buffer.from("fixture volontairement invalide, pas un vrai HEIC"),
    },
  ]);
  await p.evaluate(() => window.releaseDraft());
  await expect(p.getByRole("alert")).toContainText("corrompu.heic");
  await expect(p.locator(".photos .thumbPhoto")).toHaveCount(1);
  await expect(p.locator(".experience-form button.cta")).toBeDisabled();
  await nav(p, "Profil");
  await expect(p.locator(".experience-form")).toBeVisible();
  await p
    .getByRole("button", { name: "Continuer sans ces fichiers", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Enregistrer en brouillon", exact: true })
    .click();
  let d = await state(p);
  expect(d.visits).toHaveLength(0);
  expect(d.events).toHaveLength(0);
  expect(d.drafts[0].visit.photos).toHaveLength(1);
  await p.reload();
  await nav(p, "Quêtes");
  await openDrafts(p);
  await p.getByRole("button", { name: /Brouillon · Photos fictives/ }).click();
  await expect(p.locator(".photos .thumbPhoto img")).toBeVisible();
  await finish(p);
  d = await state(p);
  expect(d.visits[0].photos).toHaveLength(1);
  expect(d.drafts).toHaveLength(0);
});
test("Filtres : tag seul effaçable, tri et recherche conservés après navigation", async ({
  page: p,
}) => {
  await p.goto(url);
  await p.evaluate(async () => {
    const { load, persist } = await import("/src/store.ts");
    const d = await load();
    await persist(d, {
      ...d,
      quests: d.quests.map((q, i) => ({
        ...q,
        tags: i === 0 ? ["essai"] : q.tags,
      })),
    });
  });
  await p.reload();
  await nav(p, "Quêtes");
  await p
    .getByRole("button", { name: "Rechercher les quêtes", exact: true })
    .click();
  await p.getByLabel("Tag des quêtes", { exact: true }).selectOption("essai");
  await p
    .getByRole("combobox", { name: "Trier les quêtes", exact: true })
    .selectOption("name");
  await p.getByRole("button", { name: /Voir les résultats/ }).click();
  await expect(p.locator(".quest-row")).toHaveCount(1);
  await nav(p, "Profil");
  await nav(p, "Quêtes");
  await expect(p.locator(".quest-row")).toHaveCount(1);
  await p
    .getByRole("button", {
      name: "Effacer les filtres des quêtes",
      exact: true,
    })
    .click();
  await expect(p.locator(".quest-row")).toHaveCount(5);
  await p
    .getByRole("button", { name: "Rechercher les quêtes", exact: true })
    .click();
  await expect(
    p.getByRole("combobox", { name: "Trier les quêtes", exact: true }),
  ).toHaveValue("name");
});
test("Quêtes masquées : restauration individuelle sans changer les autres", async ({
  page: p,
}) => {
  await p.goto(url);
  await nav(p, "Quêtes");
  for (let i = 0; i < 2; i++) {
    await p.locator(".quest-row .entry").first().click();
    await p
      .getByRole("button", { name: "Masquer la suggestion", exact: true })
      .click();
  }
  const before = await state(p);
  expect(before.hidden).toHaveLength(2);
  await p
    .getByRole("button", { name: "Quêtes masquées (2)", exact: true })
    .click();
  await p
    .getByRole("button", { name: /^Réafficher / })
    .first()
    .click();
  await expect(p.locator(".hidden-quest")).toHaveCount(1);
  expect((await state(p)).hidden).toHaveLength(1);
});
