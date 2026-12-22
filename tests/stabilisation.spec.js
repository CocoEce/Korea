import { test, expect } from "@playwright/test";
import { setRating } from "./form-helpers.js";
test.use({ viewport: { width: 375, height: 812 } });
const url = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());
async function create(p) {
  await p.goto(url);
  await nav(p, "Quêtes");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  await p.getByText("Ajouter une expérience", { exact: true }).click();
  await p.getByLabel("Nom *", { exact: true }).fill("Saisie fictive rapide");
}
async function blockNext(p, fail = false) {
  await p.evaluate(async (fail) => {
    const url = performance
      .getEntriesByType("resource")
      .find((e) => new URL(e.name).pathname === "/src/store.ts").name;
    const { app, db } = await import(url);
    const put = app.put.bind(app);
    let once = true;
    app.put = function (...args) {
      if (!once) return put(...args);
      once = false;
      if (fail) throw Error("Quota fictif");
      return db.constructor
        .waitFor(
          new Promise((resolve) => {
            window.releaseWriting = resolve;
            window.writing = true;
          }),
        )
        .then(() => put(...args));
    };
  }, fail);
}
test("Note, photo et navigation rapprochées : toutes les modifications arrivent dans le brouillon", async ({
  page: p,
}, info) => {
  await create(p);
  await expect(p.locator(".draft-status")).toContainText(
    "Brouillon enregistré",
  );
  await blockNext(p);
  await setRating(p, 0);
  await expect.poll(() => p.evaluate(() => !!window.writing)).toBe(true);
  await p
    .getByLabel("Choisir des photos", { exact: true })
    .setInputFiles("public/icon180.png");
  const moving = nav(p, "Souvenirs");
  await p.evaluate(() => window.releaseWriting());
  await moving;
  let d = await state(p);
  expect(d.drafts).toHaveLength(1);
  expect(d.drafts[0].visit.rating).toBe(0);
  expect(d.drafts[0].visit.photos).toHaveLength(1);
  expect(d.visits).toHaveLength(0);
  expect(d.events).toHaveLength(0);
  await nav(p, "Quêtes");
  await p.getByRole("button", { name: "Brouillons (1)", exact: true }).click();
  await p
    .getByRole("button", { name: /Saisie fictive rapide/ })
    .first()
    .click();
  await expect(p.locator(".photos .thumbPhoto img")).toBeVisible();
  await p.screenshot({
    path: info.outputPath("brouillon-protege.png"),
    animations: "disabled",
  });
});
test("pagehide avant debounce : confirmation seulement après écriture, rechargement récupérable", async ({
  page: p,
}) => {
  await create(p);
  await expect(p.locator(".draft-status")).toContainText(
    "Brouillon enregistré",
  );
  await blockNext(p);
  await p.getByText("Détails du souvenir", { exact: true }).click();
  await p
    .getByLabel("Souvenir · +10 %", { exact: true })
    .fill("Dernière saisie fictive");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
  });
  await expect.poll(() => p.evaluate(() => !!window.writing)).toBe(true);
  await expect(p.locator(".draft-status")).not.toContainText(
    "Brouillon enregistré",
  );
  await p.evaluate(() => window.releaseWriting());
  await expect(p.locator(".draft-status")).toContainText(
    "Brouillon enregistré",
  );
  expect((await state(p)).drafts[0].visit.note).toBe("Dernière saisie fictive");
  await p.reload();
  expect((await state(p)).drafts[0].visit.note).toBe("Dernière saisie fictive");
});
test("Échec de sauvegarde : saisie et ancien brouillon gardés, nouvelle tentative possible", async ({
  page: p,
}) => {
  await create(p);
  await expect(p.locator(".draft-status")).toContainText(
    "Brouillon enregistré",
  );
  await blockNext(p, true);
  await p.getByLabel("Nom *", { exact: true }).fill("Dernier nom fictif");
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(p.locator(".draft-status")).toContainText("non enregistré");
  expect((await state(p)).drafts[0].quest.name).toBe("Saisie fictive rapide");
  await nav(p, "Quêtes");
  expect((await state(p)).drafts[0].quest.name).toBe("Dernier nom fictif");
});
test("Le texte est protégé avant un décodage photo lent", async ({
  page: p,
}) => {
  await create(p);
  await expect(p.locator(".draft-status")).toContainText(
    "Brouillon enregistré",
  );
  await p.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    let once = true;
    HTMLImageElement.prototype.decode = async function () {
      if (once && this.src.startsWith("blob:")) {
        once = false;
        await new Promise((ok) => {
          window.releasePhoto = ok;
          window.decoding = true;
        });
      }
      return decode.call(this);
    };
  });
  await setRating(p, 0);
  await p
    .getByLabel("Choisir des photos", { exact: true })
    .setInputFiles("public/icon180.png");
  await expect.poll(() => p.evaluate(() => !!window.decoding)).toBe(true);
  try {
    await expect
      .poll(async () => (await state(p)).drafts[0].visit.rating)
      .toBe(0);
    await expect(p.locator(".draft-status")).toContainText("photos en cours");
  } finally {
    await p.evaluate(() => window.releasePhoto());
  }
  await expect
    .poll(async () => (await state(p)).drafts[0].visit.photos.length)
    .toBe(1);
});

test("Deux soumissions immédiates : une réalisation, un ordinal et un crédit", async ({
  page: p,
}) => {
  await create(p);
  await p.evaluate(() => {
    const form = document.querySelector(".experience-form");
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(p.locator(".memory")).toHaveCount(1);
  const d = await state(p);
  expect(d.visits).toHaveLength(1);
  expect(d.visits[0].ordinal).toBe(1);
  expect(d.counters[d.visits[0].q]).toBe(1);
  expect(d.events.filter((e) => e.action === "realization")).toHaveLength(1);
  expect(d.drafts).toHaveLength(0);
});
