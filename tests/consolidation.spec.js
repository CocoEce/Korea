import { memoryAction } from "./memory-actions.js";
import { setRating } from "./form-helpers.js";
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
test.use({ viewport: { width: 390, height: 844 } });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const text = (p, name) =>
  name === "Ajouter"
    ? p.getByRole("button", { name, exact: true }).click()
    : p.getByText(name, { exact: true }).first().click();
async function boot(p, url = "http://127.0.0.1:4175/") {
  p.__dialogs = [];
  p.on("dialog", (d) => {
    p.__dialogs.push(d.message());
    return d.accept();
  });
  await p.goto(url);
}
async function openLegacyManual(p) {
  const details = p.locator("details.legacy-manual-section");
  if ((await details.getAttribute("open")) === null) {
    await details.locator("> summary").click();
  }
}
async function addPlace(p, name, kind, extra = async () => {}) {
  await nav(p, "Carte");
  await openLegacyManual(p);
  await p.getByRole("button", { name: "Ajouter un lieu", exact: true }).click();
  const form = p.locator(".place-form");
  await form.getByLabel("Nom du lieu *", { exact: true }).fill(name);
  await form.getByLabel(/^Type de lieu/).selectOption(kind);
  await extra(form);
  await form
    .getByRole("button", { name: "Enregistrer le lieu", exact: true })
    .click();
  await expect(p.getByRole("heading", { name, exact: true })).toBeVisible();
}
async function personal(p, name, details = async () => {}) {
  await nav(p, "Quêtes");
  await text(p, "Ajouter");
  await text(p, "Ajouter une expérience");
  await p.getByLabel("Nom *", { exact: true }).fill(name);
  await details(p.locator(".experience-form"));
  await p.locator(".experience-form button.cta").click();
  await expect(p.locator(".memory")).not.toHaveCount(0);
}
async function state(p) {
  return p.evaluate(async () => {
    const { load } = await import("/src/store.ts");
    return load();
  });
}

test("Carte : relations, notes indépendantes et découverte manuelle créditée une fois", async ({
  page: p,
}, info) => {
  await boot(p);
  await addPlace(p, "Séoul fictive", "city", async (f) => {
    await f
      .getByLabel("Note personnelle du lieu sur 20", { exact: true })
      .fill("5");
  });
  await addPlace(p, "Quartier fictif", "district", async (f) => {
    await f
      .getByLabel(/^Ville associée/)
      .selectOption({ label: "Séoul fictive" });
    await f
      .getByLabel("Note personnelle du lieu sur 20", { exact: true })
      .fill("17");
  });
  await addPlace(p, "Café fictif", "address", async (f) => {
    await f
      .getByLabel(/^Quartier associé/)
      .selectOption({ label: "Quartier fictif" });
    await f
      .getByLabel("Note personnelle du lieu sur 20", { exact: true })
      .fill("20");
    await f.getByLabel("Tags", { exact: true }).fill(" Café , CAFE ");
  });
  let d = await state(p);
  expect(d.places.every((p) => p.discoveredAt === undefined)).toBeTruthy();
  await personal(p, "Souvenir du café", async (f) => {
    await setRating(f, 0);
    await f.getByText("Détails du souvenir", { exact: true }).click();
    await f
      .getByLabel(/^Adresse associée/)
      .selectOption({ label: "Café fictif" });
    await f.getByLabel("Tags du souvenir", { exact: true }).fill("Cafe, cafe");
  });
  d = await state(p);
  expect(d.places.every((p) => p.discoveredAt === undefined)).toBeTruthy();
  expect(d.visits[0].tags).toEqual(["cafe"]);
  await nav(p, "Carte");
  await openLegacyManual(p);
  if (
    await p
      .getByRole("button", { name: "Retour aux lieux", exact: true })
      .isVisible()
  )
    await p
      .getByRole("button", { name: "Retour aux lieux", exact: true })
      .click();
  await p.getByRole("button", { name: /Café fictif/ }).click();
  await p
    .getByRole("button", {
      name: "Confirmer la découverte · +5 XP",
      exact: true,
    })
    .click();
  await expect(p.getByText(/Découvert manuellement · 5 XP/)).toBeVisible();
  d = await state(p);
  expect(d.geoEvents.filter((e) => e.action === "discovery")).toHaveLength(1);
  expect(d.places.filter((p) => p.discoveredAt !== undefined)).toHaveLength(1);
  await nav(p, "Profil");
  await nav(p, "Carte");
  await openLegacyManual(p);
  await expect(
    p.getByRole("button", { name: /Confirmer la découverte/ }),
  ).toHaveCount(0);
  await p.screenshot({ path: info.outputPath("adresse.png"), fullPage: true });
  await p.locator(".gear").click();
  const downloaded = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const file = await (await downloaded).path();
  await expect.poll(async () => (await state(p)).exports.length).toBe(1);
  await expect(p.locator("fieldset")).toBeEnabled();
  await p.locator("input[type=file]:not([capture])").setInputFiles(file);
  await expect
    .poll(async () =>
      (await state(p)).geoEvents.some((e) => e.action === "restoration")
        ? "ok"
        : (p.__dialogs.at(-1) ?? "En cours"),
    )
    .toBe("ok");
  const restored = await state(p);
  expect(restored.places).toHaveLength(3);
  expect(restored.geoEvents.reduce((n, e) => n + e.delta, 0)).toBe(5);
  expect(restored.visits[0].tags).toEqual(["cafe"]);
});

test("Repère manuel et mode liste hors connexion", async ({
  page: p,
  context,
}) => {
  await boot(p, "http://127.0.0.1:4173/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await p.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "image/png",
      body: fs.readFileSync("public/icon192.png"),
    }),
  );
  await nav(p, "Carte");
  await openLegacyManual(p);
  await p.getByRole("button", { name: "Ajouter un lieu", exact: true }).click();
  await p.getByLabel("Nom du lieu *", { exact: true }).fill("Repère manuel");
  await p
    .getByRole("button", { name: "Placer manuellement sur la carte", exact: true })
    .click();
  await expect(p.locator("details.legacy-manual-section .geo-map")).toBeVisible();
  await p.locator("details.legacy-manual-section .geo-map").click({ position: { x: 170, y: 170 } });
  await expect(p.getByLabel("Latitude", { exact: true })).not.toHaveValue("");
  await p
    .getByRole("button", { name: "Enregistrer le lieu", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Repère manuel", exact: true }),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Retour aux lieux", exact: true })
    .click();
  await p.locator("details.legacy-manual-section .leaflet-interactive").first().click();
  await expect(
    p.getByRole("heading", { name: "Repère manuel", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  await nav(p, "Carte");
  await openLegacyManual(p);
  await p.getByRole("button", { name: /Repère manuel/ }).click();
  await expect(
    p.getByRole("heading", { name: "Repère manuel", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("link", { name: "Ouvrir dans Google Maps" }),
  ).toHaveAttribute("href", /api=1/);
});

test("Recherche globale, tags, couvertures, export PNG et carnet lisible", async ({
  page: p,
}, info) => {
  await boot(p);
  await personal(p, "SÉOUL café", async (f) => {
    await f
      .locator("input[type=file]:not([capture])")
      .setInputFiles("public/icon180.png");
    await expect(
      p.getByText("Brouillon enregistré sur cet appareil"),
    ).toBeVisible();
    await f.getByText("Détails du souvenir", { exact: true }).click();
    await f
      .getByLabel("Souvenir · +10 %", { exact: true })
      .fill("Très belle soirée");
    await f.getByLabel("Tags du souvenir", { exact: true }).fill("Café, cafe");
  });
  await p
    .getByRole("button", { name: "Recherche globale", exact: true })
    .click();
  await p
    .getByRole("searchbox", { name: "Chercher dans tout le carnet" })
    .fill("seoul");
  await expect(
    p
      .locator(".global-search")
      .getByRole("heading", { name: "Expériences", exact: true }),
  ).toBeVisible();
  await p.getByLabel("Fermer la recherche globale", { exact: true }).click();
  await memoryAction(p, "Voir la quête");
  await p.getByText("Photo de couverture", { exact: true }).click();
  await p
    .getByRole("button", { name: "Choisir la couverture 1", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        !!(await state(p)).quests.find((q) => q.name === "SÉOUL café")?.cover,
    )
    .toBeTruthy();
  await nav(p, "Souvenirs");
  await text(p, "Top");
  await expect(
    p.getByText("Note une expérience pour commencer ton Top."),
  ).toBeVisible();
  await text(p, "Tier lists");
  await p
    .getByRole("button", { name: "Image du classement", exact: true })
    .click();
  await expect(p.locator(".tier-preview")).toBeVisible();
  let promise = p.waitForEvent("download");
  await p
    .getByRole("link", { name: "Télécharger l’image", exact: true })
    .click();
  let file = await (await promise).path();
  expect(fs.readFileSync(file).subarray(1, 4).toString()).toBe("PNG");
  await p.screenshot({
    path: info.outputPath("tier-export.png"),
    fullPage: true,
  });
  await p.locator(".gear").click();
  promise = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter mon carnet lisible", exact: true })
    .click();
  file = await (await promise).path();
  const z = new ZipReader(new Uint8ArrayReader(fs.readFileSync(file)), {
    useWebWorkers: false,
  });
  const entries = await z.getEntries();
  expect(entries.some((e) => e.filename === "adresses.csv")).toBeTruthy();
  const journal = JSON.parse(
    await entries
      .find((e) => e.filename === "journal.json")
      .getData(new TextWriter()),
  );
  expect(journal[0].note).toBe("Très belle soirée");
  expect(journal[0].photos).toHaveLength(1);
  await z.close();
});

test("Fusion avec aperçu sans gain puis récupération immédiate", async ({
  page: p,
}) => {
  await boot(p);
  await personal(p, "Source fictive");
  await personal(p, "Destination fictive");
  const before = await state(p);
  await memoryAction(p, "Voir la quête", "Source fictive");
  await p.getByText("Fusionner avec une autre quête", { exact: true }).click();
  await p
    .getByLabel(/^Quête de destination/)
    .selectOption({ label: "Destination fictive" });
  await p
    .getByRole("button", { name: "Vérifier et fusionner", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Confirmer la fusion", exact: true })
    .click();
  await expect(p.locator(".memory")).toHaveCount(2);
  let after = await state(p);
  expect(after.visits.map((v) => v.id).sort()).toEqual(
    before.visits.map((v) => v.id).sort(),
  );
  expect(new Set(after.visits.map((v) => v.q)).size).toBe(1);
  expect(
    after.events
      .filter((e) => e.action === "merge")
      .reduce((n, e) => n + e.delta, 0),
  ).toBe(0);
  await p.locator(".gear").click();
  await p.getByText("Historique des fusions · 1", { exact: true }).click();
  await p
    .getByRole("button", { name: "Récupérer avant cette fusion", exact: true })
    .click();
  after = await state(p);
  expect(new Set(after.visits.map((v) => v.q)).size).toBe(2);
  expect(after.merges[0].undone).toBeTruthy();
});

test("Quête et lieu supprimés restent récupérables, avec filtres du carnet", async ({
  page: p,
}) => {
  await boot(p);
  await personal(p, "Quête à récupérer fictive");
  await memoryAction(p, "Voir la quête");
  await p
    .getByRole("button", { name: "Supprimer la quête", exact: true })
    .click();
  await p.locator(".gear").click();
  await p.getByText("Quêtes et lieux supprimés · 1", { exact: true }).click();
  await p
    .getByRole("button", {
      name: "Restaurer la quête et ses souvenirs",
      exact: true,
    })
    .click();
  await nav(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(1);
  await addPlace(p, "Lieu à récupérer fictif", "district", async (f) => {
    await f.getByLabel("Ville (nom)", { exact: true }).fill("Séoul");
  });
  await p.getByRole("button", { name: /Confirmer la découverte/ }).click();
  await p
    .getByRole("button", { name: "Supprimer le lieu", exact: true })
    .click();
  expect((await state(p)).places[0].deletedAt).toBeDefined();
  await nav(p, "Profil");
  await p.getByRole("button", { name: /Statistiques/ }).click();
  await expect(
    p
      .locator(".stats-grid p")
      .filter({ hasText: "Quartiers découverts" })
      .locator("b"),
  ).toHaveText("0");
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await p.locator(".gear").click();
  await p.getByText("Quêtes et lieux supprimés · 1", { exact: true }).click();
  await p
    .getByRole("button", { name: "Restaurer le lieu", exact: true })
    .click();
  await nav(p, "Carte");
  await openLegacyManual(p);
  await p.getByText("Rechercher et filtrer", { exact: true }).click();
  await p.getByLabel("Ville à afficher", { exact: true }).fill("seoul");
  await expect(
    p.getByRole("button", { name: /Lieu à récupérer fictif/ }),
  ).toBeVisible();
  await p.getByLabel("Ville à afficher", { exact: true }).fill("busan");
  await expect(
    p.getByRole("button", { name: /Lieu à récupérer fictif/ }),
  ).toHaveCount(0);
  const d = await state(p);
  expect(d.geoEvents.reduce((n, e) => n + e.delta, 0)).toBe(20);
});

test("Les coups de cœur réalisés restent séparés des envies et filtrent le Top", async ({
  page: p,
}) => {
  await boot(p);
  await personal(p, "Premier coup de cœur fictif", async (f) => {
    await setRating(f, 0);
  });
  await p.getByRole("button", { name: "Coup de cœur", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Coup de cœur", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await state(p)).hearts.length).toBe(1);
  await personal(p, "Deuxième découverte fictive", async (f) => {
    await setRating(f, 20);
  });
  await p
    .getByRole("button", { name: "Filtrer les souvenirs", exact: true })
    .click();
  await p.getByLabel("Mes coups de cœur", { exact: true }).check();
  await p
    .getByRole("button", { name: "Voir les résultats", exact: true })
    .click();
  await expect(p.locator(".memory")).toHaveCount(1);
  await p.getByText("Top", { exact: true }).click();
  await expect(p.getByText(/1\. Premier coup de cœur fictif/)).toBeVisible();
  await expect(
    p.getByRole("button", { name: /Deuxième découverte fictive/ }),
  ).toHaveCount(0);
  const d = await state(p);
  expect(d.hearts).toHaveLength(1);
  expect(d.stars).toHaveLength(0);
});
