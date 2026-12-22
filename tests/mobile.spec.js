import { memoryAction } from "./memory-actions.js";
import { setRating } from "./form-helpers.js";
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: process.env.CHROME
    ? { executablePath: process.env.CHROME }
    : {},
});
const click = async (p, t) => {
  if (["Précédente", "Suivante"].includes(t))
    return p.getByRole("button", { name: t, exact: true }).click();
  if (t === "Ajouter")
    return p.getByRole("button", { name: t, exact: true }).click();
  if (t.startsWith("Brouillon ·"))
    await p.getByRole("button", { name: /^Brouillons \(/ }).click();
  if (
    ["Gastronomie", "Culture", "Aventure", "Snack", "Vie locale"].includes(t) &&
    (await p.locator(".quest-categories").isVisible())
  )
    return p
      .locator(".quest-categories")
      .getByRole("button", { name: t, exact: true })
      .click();
  return p.getByText(t, { exact: true }).first().click();
};
const save = (p) => p.locator("button.cta").click();
async function create(p, name) {
  await click(p, "Ajouter");
  await click(p, "Ajouter une expérience");
  await p.getByLabel("Nom *").fill(name);
}
async function ready(p, url = "http://127.0.0.1:4173/") {
  p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  p.on("dialog", (d) =>
    d.type() === "prompt" ? d.accept("Mes plats") : d.accept(),
  );
  await p.goto(url);
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await click(p, "Quêtes");
}
test("Brouillon avec photos hors ligne, journal, top, répétition et ZIP", async ({
  page: p,
  context,
}, info) => {
  await ready(p);
  await context.setOffline(true);
  await create(p, "Bibimbap test");
  await setRating(p, 15);
  await p.getByText("Détails du souvenir", { exact: true }).click();
  await p.getByLabel("Souvenir ·").fill("Une belle soirée");
  await p
    .locator("input[type=file]:not([capture])")
    .setInputFiles(["public/icon180.png", "public/icon192.png"]);
  await expect(
    p.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await p.reload();
  await click(p, "Quêtes");
  await click(p, "Brouillon · Bibimbap test");
  await expect(p.getByLabel("Souvenir ·")).toHaveValue("Une belle soirée");
  await expect(p.locator(".photos .thumbPhoto")).toHaveCount(2);
  await save(p);
  await expect(p.locator(".memory")).toHaveCount(1);
  await click(p, "Top");
  await expect(p.getByRole("button", { name: /15\/20/ })).toBeVisible();
  await click(p, "Journal");
  await memoryAction(p, "Voir la quête");
  await click(p, "Ajouter un souvenir");
  await setRating(p, 19);
  await save(p);
  await expect(p.locator(".memory")).toHaveCount(2);
  await click(p, "Top");
  await expect(p.getByRole("button", { name: /17\/20/ })).toBeVisible();
  await click(p, "Galerie");
  await expect(p.locator(".gallery .thumbPhoto")).toHaveCount(2);
  await p
    .getByText(/Ouvrir ·/)
    .first()
    .click();
  await expect(p.locator(".memory-lightbox img")).toBeVisible();
  await click(p, "Suivante");
  await click(p, "Voir l’expérience");
  await expect(p.getByLabel("Note sur")).toHaveValue("15");
  await click(p, "Souvenirs");
  await p.locator(".gear").click();
  const download = p.waitForEvent("download");
  await click(p, "Exporter ma sauvegarde");
  const path = await (await download).path();
  await p.locator("input[type=file]:not([capture])").setInputFiles(path);
  await click(p, "Souvenirs");
  await click(p, "Journal");
  await expect(p.locator(".memory")).toHaveCount(2);
  await p.screenshot({ path: info.outputPath("journal.png"), fullPage: true });
});
test("Favoris en tête, formulaire obligatoire, classement indépendant", async ({
  page: p,
}) => {
  await ready(p);
  await p.locator(".quest-bookmark").first().click();
  await click(p, "Culture");
  await p.locator(".quest-bookmark").first().click();
  await expect(p.locator(".quest-bookmark").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.locator("article .tick").first().click();
  await expect(
    p.getByRole("heading", { name: "Mes photos", exact: true }),
  ).toBeVisible();
  await save(p);
  await expect(p.locator(".memory")).toHaveCount(1);
  await click(p, "Tier lists");
  const makeTier = async (title, rank) => {
    await click(p, "Créer une tier list");
    await p.getByLabel("Titre de la tier list").fill(title);
    await click(p, "Créer mon classement");
    await click(p, "Ajouter des découvertes");
    await p.getByRole("checkbox").first().check();
    await click(p, "Ajouter (1)");
    await p
      .getByRole("button", { name: /^Classer / })
      .first()
      .click();
    await p
      .getByRole("button", { name: "Placer en " + rank, exact: true })
      .click();
    await expect(
      p.locator('[data-rank="' + rank + '"] .rank-item'),
    ).toHaveCount(1);
    await p.getByLabel("Fermer le choix du rang").click();
  };
  await makeTier("Mes plats", "S");
  await makeTier("Mes lieux", "B");
  await click(p, "Quêtes");
  await create(p, "Brouillon exporté");
  await p
    .locator("input[type=file]:not([capture])")
    .setInputFiles("public/icon180.png");
  await expect(
    p.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await p.locator(".gear").click();
  const downloaded = p.waitForEvent("download");
  await click(p, "Exporter ma sauvegarde");
  const archive = await (await downloaded).path();
  await p.locator("input[type=file]:not([capture])").setInputFiles(archive);
  await click(p, "Quêtes");
  await click(p, "Brouillon · Brouillon exporté");
  await expect(p.locator(".photos .thumbPhoto")).toHaveCount(1);

  await p.reload();
  await click(p, "Souvenirs");
  await click(p, "Tier lists");
  await p
    .locator(".list-switcher")
    .getByRole("button", { name: /Mes plats/ })
    .click();
  await expect(p.locator('[data-rank="S"] .rank-item')).toHaveCount(1);
  await p
    .locator(".list-switcher")
    .getByRole("button", { name: /Mes lieux/ })
    .click();
  await expect(p.locator('[data-rank="B"] .rank-item')).toHaveCount(1);
});
test("Ancienne sauvegarde, 320 px et sous-chemin hors ligne", async ({
  page: p,
  context,
}) => {
  const catalog = JSON.parse(fs.readFileSync("public/catalogue.json"));
  const old = {
    format: 1,
    version: catalog.version,
    quests: catalog.items,
    visits: [
      {
        id: "old",
        q: catalog.items[0].id,
        base: 40,
        day: "2025-01-01",
        time: 1,
        photos: [],
        rating: 0,
        loc: "Séoul",
        note: "Voyage",
      },
    ],
    stars: [catalog.items[0].id, catalog.items[1].id],
    hidden: [],
    changed: 1,
    backup: 0,
    since: 0,
  };
  await p.setViewportSize({ width: 320, height: 640 });
  await ready(p, "http://127.0.0.1:4174/Korea/");
  await p.locator(".gear").click();
  const z = new ZipWriter(new Uint8ArrayWriter(), {
    level: 0,
    useWebWorkers: false,
  });
  await z.add("gnouf.json", new TextReader(JSON.stringify(old)));
  await p.locator("input[type=file]:not([capture])").setInputFiles({
    name: "old.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(await z.close()),
  });
  await click(p, "Profil");
  await expect(p.getByText("60 XP", { exact: true })).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await context.setOffline(true);
  await p.reload();
  await click(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(1);
});

test("Migration IndexedDB v1 avec photo, puis enrichissement sans doublon", async ({
  page: p,
}) => {
  const catalog = JSON.parse(fs.readFileSync("public/catalogue.json"));
  const old = {
    format: 1,
    version: catalog.version,
    quests: catalog.items,
    visits: [
      {
        id: "old",
        q: catalog.items[0].id,
        base: 40,
        day: "2025-01-01",
        time: 1,
        photos: ["legacy-photo"],
        rating: null,
        loc: "",
        note: "",
      },
    ],
    stars: [catalog.items[0].id],
    hidden: [],
    changed: 1,
    backup: 0,
    since: 0,
  };
  const photo = fs.readFileSync("public/icon180.png").toString("base64");
  await p.addInitScript(
    ({ old, photo }) => {
      if (location.origin === "null" || sessionStorage.getItem("seed")) return;
      sessionStorage.setItem("seed", "yes");
      const req = indexedDB.open("gnouf-/", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("app");
        req.result.createObjectStore("images");
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        const tx = db.transaction(["app", "images"], "readwrite");
        tx.objectStore("app").put(old, "main");
        tx.objectStore("images").put(
          Uint8Array.from(atob(photo), (c) => c.charCodeAt(0)).buffer,
          "legacy-photo",
        );
        tx.oncomplete = () => db.close();
      };
    },
    { old, photo },
  );
  await ready(p);
  await click(p, "Profil");
  await expect(p.getByText("52 XP", { exact: true })).toBeVisible();
  await click(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(1);
  await expect(p.locator(".memory img")).toBeVisible();
  await memoryAction(p, "Modifier");
  await setRating(p, 0);
  await save(p);
  await click(p, "Profil");
  await expect(p.getByText("60 XP", { exact: true })).toBeVisible();
  await p.reload();
  await click(p, "Profil");
  await expect(p.getByText("60 XP", { exact: true })).toBeVisible();
});
test("ZIP invalide conserve les souvenirs", async ({ page: p }) => {
  await ready(p);
  await create(p, "Original");
  await save(p);
  await p.locator(".gear").click();
  const rejected = p.waitForEvent("dialog");
  await p.locator("input[type=file]:not([capture])").setInputFiles({
    name: "invalid.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("invalide"),
  });
  await rejected;
  await expect(p.locator("fieldset")).toBeEnabled();
  await p.reload();
  await click(p, "Souvenirs");
  await expect(p.locator(".memory")).toHaveCount(1);
  await expect(p.getByText("Original", { exact: true })).toBeVisible();
});

test("Tier lists : classement tactile, ordre dans un rang, renommage et suppression", async ({
  page: p,
  context,
  browserName,
}, info) => {
  await ready(p);
  const catalog = JSON.parse(fs.readFileSync("public/catalogue.json"));
  const quests = catalog.items.filter((q) => q.c === 0).slice(0, 3);
  const data = {
    format: 1,
    version: catalog.version,
    quests: catalog.items,
    visits: quests.map((q, i) => ({
      id: "rank-" + i,
      q: q.id,
      base: 40,
      day: "2025-01-01",
      time: i + 1,
      photos: [],
      rating: 15,
      loc: "",
      note: "",
    })),
    stars: [],
    hidden: [],
    changed: 1,
    backup: 0,
    since: 0,
  };
  await p.locator(".gear").click();
  const z = new ZipWriter(new Uint8ArrayWriter(), {
    level: 0,
    useWebWorkers: false,
  });
  await z.add("gnouf.json", new TextReader(JSON.stringify(data)));
  await p.locator("input[type=file]:not([capture])").setInputFiles({
    name: "tiers.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(await z.close()),
  });
  await click(p, "Souvenirs");
  await click(p, "Tier lists");
  await click(p, "Créer une tier list");
  await p.getByLabel("Titre de la tier list").fill("Mes découvertes");
  await click(p, "Créer mon classement");
  await click(p, "Ajouter des découvertes");
  for (const box of await p.getByRole("checkbox").all()) await box.check();
  await click(p, "Ajouter (3)");
  for (const [i, rank] of [
    [0, "A"],
    [1, "B"],
    [2, "A"],
  ]) {
    await p
      .getByRole("button", { name: "Classer " + quests[i].name, exact: true })
      .click();
    await p
      .getByRole("button", { name: "Placer en " + rank, exact: true })
      .click();
    if (i !== 2) await p.getByLabel("Fermer le choix du rang").click();
  }
  await click(p, "Avant");
  await expect(p.locator('[data-rank="A"] .rank-name')).toHaveText([
    quests[2].name,
    quests[0].name,
  ]);
  await click(p, "Après");
  await expect(p.locator('[data-rank="A"] .rank-name')).toHaveText([
    quests[0].name,
    quests[2].name,
  ]);
  await p.getByLabel("Fermer le choix du rang").click();
  await p.locator(".tier-board").scrollIntoViewIfNeeded();
  const handle = await p
    .getByLabel("Déplacer " + quests[2].name, { exact: true })
    .boundingBox();
  const destination = await p.locator('[data-rank="S"]').boundingBox();
  if (browserName === "chromium") {
    const cdp = await context.newCDPSession(p);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 },
      ],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: destination.x + destination.width / 2,
          y: destination.y + destination.height / 2,
        },
      ],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(p.locator('[data-rank="S"] .rank-name')).toHaveText([
      quests[2].name,
    ]);
    await p.getByRole("button", { name: "Placer en A", exact: true }).click();
    await p.getByLabel("Fermer le choix du rang").click();
    await cdp.detach();
  }

  await p
    .locator(".tier-lists")
    .getByRole("button", { name: "Modifier", exact: true })
    .click();
  await p.getByLabel("Titre de la tier list").fill("Le meilleur du voyage");
  await click(p, "Enregistrer le classement");
  await expect(
    p.getByRole("heading", { name: "Le meilleur du voyage" }),
  ).toBeVisible();
  await p.screenshot({
    path: info.outputPath("tier-lists.png"),
    fullPage: true,
  });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await p.reload();
  await click(p, "Souvenirs");
  await click(p, "Tier lists");
  await p
    .locator(".list-switcher")
    .getByRole("button", { name: /Le meilleur du voyage/ })
    .click();
  await expect(p.locator('[data-rank="A"] .rank-name')).toHaveText([
    quests[0].name,
    quests[2].name,
  ]);
  await click(p, "Supprimer cette tier list");
  await click(p, "Confirmer la suppression");
  await expect(p.locator(".tier-board")).toHaveCount(1);
  await expect(
    p.getByRole("heading", { name: "Le meilleur du voyage" }),
  ).toHaveCount(0);
  await click(p, "Journal");
  await expect(p.locator(".memory")).toHaveCount(3);
});

test("Formulaire : photos et validation visibles, saisie sans perte de focus", async ({
  page: p,
}, info) => {
  await ready(p);
  await p.locator("article .tick").first().click();
  await expect(
    p.getByRole("button", { name: "Prendre une photo", exact: true }),
  ).toBeVisible();
  const note = p.getByLabel("Note sur");
  await setRating(p, 18);
  await expect(
    p.getByText("Brouillon enregistré sur cet appareil"),
  ).toBeVisible();
  await expect(note).toBeFocused();
  await expect(
    p.getByRole("button", { name: /Terminer l’expérience/ }),
  ).toBeInViewport();
  await p.screenshot({
    path: info.outputPath("experience.png"),
    fullPage: true,
  });
  await p.getByRole("button", { name: /Terminer l’expérience/ }).click();
  await expect(p.getByText("Souvenir enregistré !")).toBeVisible();
  await expect(p.locator(".memory")).toHaveCount(1);
});

test("Classements par catégorie automatiques et bonus en bas", async ({
  page: p,
}, info) => {
  await ready(p);
  for (const [c, name] of [
    [0, "Plat du voyage"],
    [1, "Balade culturelle"],
  ]) {
    await click(p, "Quêtes");
    await create(p, name);
    await p.locator("form select").first().selectOption(String(c));
    await save(p);
  }
  await click(p, "Tier lists");
  await expect(p.locator(".tier-category-tabs button")).toHaveCount(5);
  await expect(p.locator('[data-rank="Non classé"] .rank-name')).toHaveText([
    "Plat du voyage",
  ]);
  await expect(
    p.getByRole("button", { name: "Ajouter des découvertes", exact: true }),
  ).toHaveCount(0);
  await p
    .getByRole("button", { name: "Classer Plat du voyage", exact: true })
    .click();
  await p.getByRole("button", { name: "Placer en S", exact: true }).click();
  await p.getByLabel("Fermer le choix du rang").click();
  await p
    .locator(".tier-category-tabs")
    .getByRole("button", { name: "Culture", exact: true })
    .click();
  await expect(p.locator('[data-rank="Non classé"] .rank-name')).toHaveText([
    "Balade culturelle",
  ]);
  await p.reload();
  await click(p, "Souvenirs");
  await click(p, "Tier lists");
  await expect(p.locator('[data-rank="S"] .rank-name')).toHaveText([
    "Plat du voyage",
  ]);
  const board = await p.locator(".tier-board").boundingBox(),
    bonus = await p.locator(".tier-bonus").boundingBox();
  expect(bonus.y).toBeGreaterThan(board.y + board.height);
  await p.screenshot({
    path: info.outputPath("category-tiers.png"),
    fullPage: true,
  });
});
