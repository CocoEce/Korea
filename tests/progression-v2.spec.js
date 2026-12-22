import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  ZipWriter,
  ZipReader,
  Uint8ArrayWriter,
  Uint8ArrayReader,
  TextReader,
  TextWriter,
} from "@zip.js/zip.js";
import { legacyGame } from "./game-fixtures.mjs";

const origin = "http://127.0.0.1:4175/";
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
test.use({ viewport: { width: 375, height: 812 } });

async function seedLegacy(p, points = 0) {
  await p.goto(origin);
  await expect(p.locator(".avatar-name")).toBeVisible();
  await p.evaluate(
    async ({ raw, points }) => {
      const { db } = await import("/src/store.ts");
      const bytes = await (await fetch("/icon180.png")).arrayBuffer();
      const name = db.name;
      db.close();
      await new Promise((ok, no) => {
        const r = indexedDB.deleteDatabase(name);
        r.onsuccess = ok;
        r.onerror = () => no(r.error);
      });
      // Dexie multiplies its schema version by ten for native IndexedDB.
      const database = await new Promise((ok, no) => {
        const r = indexedDB.open(name, 50);
        r.onupgradeneeded = () => {
          ["app", "images", "staging"].forEach((name) =>
            r.result.createObjectStore(name),
          );
          r.result
            .createObjectStore("snapshots", { keyPath: "id" })
            .createIndex("at", "at");
        };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      await new Promise((ok, no) => {
        const tx = database.transaction(
          ["app", "images", "snapshots"],
          "readwrite",
        );
        tx.objectStore("app").put(raw, "main");
        tx.objectStore("images").put(bytes, "old-photo");
        for (let i = 0; i < points; i++)
          tx.objectStore("snapshots").put({
            id: "old-point-" + i,
            at: i + 1,
            data: raw,
            ids: ["old-photo"],
            label: "Point fictif " + i,
            size: 100,
          });
        tx.oncomplete = ok;
        tx.onabort = () => no(tx.error);
      });
      database.close();
    },
    { raw: legacyGame(), points },
  );
}

async function readZip(file) {
  const zip = new ZipReader(new Uint8ArrayReader(fs.readFileSync(file)));
  try {
    const entries = await zip.getEntries();
    return {
      data: JSON.parse(
        await entries
          .find((x) => x.filename === "gnouf.json")
          .getData(new TextWriter()),
      ),
      names: entries.map((x) => x.filename),
    };
  } finally {
    await zip.close();
  }
}

test("Migration IndexedDB réelle : point brut supplémentaire, photos, bilan et idempotence", async ({
  page: p,
}) => {
  await seedLegacy(p, 3);
  await p.reload();
  await expect(
    p.getByRole("button", {
      name: "Progression mise à jour · voir le bilan",
      exact: true,
    }),
  ).toBeVisible();
  const d = await state(p);
  expect(d.progressionMigration).toMatchObject({
    oldLevel: 15,
    newLevel: 5,
    xp: 258,
    acknowledged: false,
  });
  expect(d.avatarChoices).toEqual(legacyGame().avatarChoices);
  expect(d.selectedAvatarId).toBe("level-11-gastronomie");
  expect(
    await p.evaluate(async () => {
      const { db, images } = await import("/src/store.ts");
      const points = await db.table("snapshots").toArray();
      return {
        points: points.length,
        raw: points.find((x) => x.id === "before-progression-v2").data,
        photos: await images.count(),
      };
    }),
  ).toEqual({
    points: 4,
    raw: JSON.parse(JSON.stringify(legacyGame())),
    photos: 1,
  });
  await p.reload();
  expect((await state(p)).revision).toBe(d.revision);
  await p
    .getByRole("button", {
      name: "Progression mise à jour · voir le bilan",
      exact: true,
    })
    .click();
  await expect(p.locator(".migration-summary")).toContainText("258 XP");
  if (process.env.GNOUF_CAPTURE_DIR && test.info().project.name === "webkit") {
    fs.mkdirSync(process.env.GNOUF_CAPTURE_DIR, { recursive: true });
    await p.screenshot({
      path: path.join(process.env.GNOUF_CAPTURE_DIR, "migration.png"),
      animations: "disabled",
    });
  }
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await nav(p, "Réglages");
  await p
    .getByText("Points de récupération locaux · 4/4", { exact: true })
    .click();
  const point = p
    .locator(".extra-details section")
    .filter({ hasText: "Avant les règles de progression 2" });
  const download = p.waitForEvent("download");
  await point
    .getByRole("button", { name: "Exporter ce point", exact: true })
    .click();
  const exported = await readZip(await (await download).path());
  expect(exported.data).toEqual(JSON.parse(JSON.stringify(legacyGame())));
  expect(exported.names).toContain("photos/old-photo.jpg");
});

test("Échec d’écriture durant la migration : transaction annulée et données historiques intactes", async ({
  page: p,
}) => {
  await seedLegacy(p, 1);
  await p.addInitScript(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, ...args) {
      if (this.name === "app" && value?.rulesVersion === 2)
        throw new DOMException("Quota fictif", "QuotaExceededError");
      return original.call(this, value, ...args);
    };
  });
  await p.reload();
  await expect(p.getByText(/Ouverture interrompue/)).toBeVisible();
  const actual = await p.evaluate(async () => {
    const database = await new Promise((ok, no) => {
      const r = indexedDB.open("gnouf-/");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const tx = database.transaction(["app", "images", "snapshots"]);
    const get = (request) =>
      new Promise((ok, no) => {
        request.onsuccess = () => ok(request.result);
        request.onerror = () => no(request.error);
      });
    const [raw, photos, points] = await Promise.all([
      get(tx.objectStore("app").get("main")),
      get(tx.objectStore("images").count()),
      get(tx.objectStore("snapshots").getAll()),
    ]);
    const version = database.version;
    database.close();
    return { raw, photos, ids: points.map((x) => x.id), version };
  });
  expect(actual).toEqual({
    raw: JSON.parse(JSON.stringify(legacyGame())),
    photos: 1,
    ids: ["old-point-0"],
    version: 50,
  });
});

test("Ancien ZIP : migration à l’import, image et original récupérables sans révélation artificielle", async ({
  page: p,
}) => {
  const zip = new ZipWriter(new Uint8ArrayWriter(), {
    level: 0,
    useWebWorkers: false,
  });
  await zip.add("gnouf.json", new TextReader(JSON.stringify(legacyGame())));
  await zip.add(
    "photos/old-photo.jpg",
    new Uint8ArrayReader(fs.readFileSync("public/icon180.png")),
  );
  const buffer = Buffer.from(await zip.close());
  p.on("dialog", (d) => d.accept());
  await p.goto(origin);
  await nav(p, "Réglages");
  await p.locator("input[type=file]:not([capture])").setInputFiles({
    name: "ancien-fictif.zip",
    mimeType: "application/zip",
    buffer,
  });
  await expect(p.locator(".avatar-name")).toBeVisible();
  expect((await state(p)).progressionMigration.xp).toBe(258);
  expect(
    await p.evaluate(async () => {
      const { db, images } = await import("/src/store.ts");
      return {
        point: (await db.table("snapshots").get("before-progression-v2")).data,
        photos: await images.count(),
      };
    }),
  ).toEqual({ point: JSON.parse(JSON.stringify(legacyGame())), photos: 1 });
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
  await p.getByRole("button", { name: /Évolutions/ }).click();
  await expect(p.locator(".avatar-history figure")).toHaveCount(3);

  await expect(
    p
      .locator(".avatar-history")
      .getByRole("button", { name: "Utiliser cet avatar", exact: true }),
  ).toHaveCount(2);
  await p
    .locator(".avatar-history figure")
    .filter({ hasText: "Bibimgnouf" })
    .getByRole("button", { name: "Utiliser cet avatar", exact: true })
    .click();
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await p.reload();
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
});

test("Album : choix manuel compatible, scène et sélection conservées après ZIP et rechargement", async ({
  page: p,
}) => {
  await p.goto(origin);
  await expect(p.locator(".avatar-name")).toBeVisible();
  await p.evaluate(async () => {
    const { load, persist } = await import("/src/store.ts");
    const { blank, Place } = await import("/src/model.ts");
    const { recordTransition } = await import("/src/lifecycle.ts");
    const { legacyGame } = await import("/tests/game-fixtures.mjs");
    const q = legacyGame().quests[0],
      v = { ...legacyGame().visits[0], photos: [], rulesVersion: 2 };
    const place = Place.parse({
      id: "fictif",
      name: "Import fictif",
      source: "google-maps",
      kind: "address",
      discoveredAt: 100,
      geoXP: 1300,
    });
    const d = recordTransition(
      blank(),
      { ...blank(), quests: [q], visits: [v], places: [place] },
      200,
    );
    await persist(await load(), d);
  });
  await p.reload();
  await expect(p.locator(".avatar-name")).toHaveText("Bulgognouf");
  await p.getByRole("button", { name: /Évolutions/ }).click();
  await p
    .locator(".avatar-history figure")
    .filter({ hasText: "Tourisgnouf" })
    .getByRole("button", { name: "Utiliser cet avatar", exact: true })
    .click();
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-scene",
    "arrival",
  );
  await p.getByRole("button", { name: /Évolutions/ }).click();
  await p
    .locator(".avatar-history figure")
    .filter({ hasText: "Bibimgnouf" })
    .getByRole("button", { name: "Utiliser cet avatar", exact: true })
    .click();
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-scene",
    "gastronomie",
  );
  if (process.env.GNOUF_CAPTURE_DIR && test.info().project.name === "webkit") {
    await p.getByRole("button", { name: /Évolutions/ }).click();
    await p
      .locator(".avatar-history img")
      .evaluateAll(async (images) =>
        Promise.all(images.map((image) => image.decode())),
      );
    await p.screenshot({
      path: path.join(process.env.GNOUF_CAPTURE_DIR, "album.png"),
      animations: "disabled",
    });
    await p.getByLabel("Fermer le panneau", { exact: true }).click();
  }
  await p.reload();
  await expect(p.locator(".avatar-name")).toHaveText("Bibimgnouf");
  await nav(p, "Réglages");
  const download = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const exported = await readZip(await (await download).path());
  expect(exported.data.rulesVersion).toBe(2);
  expect(exported.data.selectedAvatarId).toBe("level-06-gastronomie");
});

test("Import avant toute quête : paliers visibles en attente puis résolution ordonnée par une expérience", async ({
  page: p,
}) => {
  await p.goto(origin);
  await expect(p.locator(".avatar-name")).toBeVisible();
  await p.evaluate(async () => {
    const { load, persist } = await import("/src/store.ts");
    const { blank, Place } = await import("/src/model.ts");
    const { recordTransition } = await import("/src/lifecycle.ts");
    const place = Place.parse({
      id: "fictif",
      name: "Import fictif",
      source: "google-maps",
      kind: "address",
      discoveredAt: 100,
      geoXP: 1930,
    });
    await persist(
      await load(),
      recordTransition(blank(), { ...blank(), places: [place] }, 100),
    );
  });
  await p.reload();
  await expect(p.locator(".pending-evolutions")).toContainText("6, 11");
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  expect((await state(p)).avatarChoices).toHaveLength(0);
  await nav(p, "Quêtes");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  await p.getByText("Ajouter une expérience", { exact: true }).click();
  await p.getByLabel("Nom *", { exact: true }).fill("Culture fictive");
  await p.getByLabel("Catégorie", { exact: true }).selectOption("1");
  await p.locator(".experience-form button.cta").click();
  await expect(p.locator(".evolution-reveal")).toHaveAttribute(
    "data-avatar",
    "level-06-culture",
  );
  await p
    .getByRole("button", { name: "Fermer la révélation", exact: true })
    .click();
  await expect(p.locator(".evolution-reveal")).toHaveAttribute(
    "data-avatar",
    "level-11-culture",
  );
  await p
    .getByRole("button", { name: "Fermer la révélation", exact: true })
    .click();
  expect((await state(p)).pendingEvolutions).toEqual([]);
  await nav(p, "Profil");
  await expect(p.locator(".avatar-name")).not.toHaveText("Tourisgnouf");
  await p.reload();
  await expect(p.locator(".evolution-reveal")).toHaveCount(0);
});

test("Simulateur retiré de la distribution : 404 en ligne et hors ligne, PWA utilisable", async ({
  page: p,
  context,
  request,
}) => {
  for (const url of [
    origin,
    "http://127.0.0.1:4173/",
    "http://127.0.0.1:4174/Korea/",
  ])
    expect((await request.get(url + "progression.html")).status()).toBe(404);
  await p.goto("http://127.0.0.1:4174/Korea/");
  await nav(p, "Réglages");
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await expect(p.getByRole("link", { name: /Atelier/ })).toHaveCount(0);
  await context.setOffline(true);
  await p.reload();
  await expect(p.locator(".avatar-name")).toBeVisible();
  expect(
    await p.evaluate(async () => (await fetch("./progression.html")).status),
  ).toBe(404);
  expect(
    await p.evaluate(async () => {
      const urls = (
        await Promise.all(
          (await caches.keys()).map(async (key) =>
            (await (await caches.open(key)).keys()).map((r) => r.url),
          ),
        )
      ).flat();
      return urls.some((url) => url.endsWith("/progression.html"));
    }),
  ).toBe(false);
});
