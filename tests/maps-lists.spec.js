import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";

test.use({ viewport: { width: 375, height: 812 } });

const origin = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());

async function mockTiles(p) {
  await p.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "image/png",
      body: fs.readFileSync("public/icon192.png"),
    }),
  );
}

test("Carte Google Maps : Gnouf par défaut, sélecteur Gnouf à faire, marqueur et lien Google Maps", async ({
  page: p,
}) => {
  await mockTiles(p);
  await p.goto(origin);
  await nav(p, "Carte");

  // Gnouf est sélectionné par défaut
  await expect(p.getByRole("tab", { name: /Gnouf 0/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(p.getByRole("tab", { name: /Gnouf à faire 0/ })).toHaveAttribute(
    "aria-selected",
    "false",
  );

  // Importer Gnouf.csv et Gnouf à faire.csv
  await p.getByRole("button", { name: "Actualiser", exact: true }).click();
  await p
    .getByLabel("Importer des listes Google Maps", { exact: true })
    .setInputFiles([
      {
        name: "Gnouf.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          [
            "Title,URL,Latitude,Longitude",
            "Café Bukchon,https://www.google.com/maps?cid=1001,37.5826,126.9830",
            "Marché sans GPS,https://www.google.com/maps?cid=1002,,",
          ].join("\n"),
        ),
      },
      {
        name: "Gnouf à faire.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          [
            "Title,URL,Latitude,Longitude",
            "Parc Hangang,https://www.google.com/maps?cid=2001,37.5283,126.9342",
          ].join("\n"),
        ),
      },
    ]);

  await expect(p.locator(".maps-preview")).toContainText("3 nouveau(x)");
  await p
    .getByRole("button", { name: "Importer ces lieux", exact: true })
    .click();

  // Vérifie les compteurs des deux onglets
  await expect(p.getByRole("tab", { name: /Gnouf 2/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(p.getByRole("tab", { name: /Gnouf à faire 1/ })).toBeVisible();

  // 1 marqueur sur la carte pour Gnouf (et 1 lieu sans coordonnées signalé)
  await expect(
    p.locator(".maps-lists-view .leaflet-interactive"),
  ).toHaveCount(1);
  await expect(p.locator(".maps-unpositioned-note")).toContainText(
    "1 lieu de « Gnouf » sans coordonnées",
  );

  // Clic sur le marqueur : affiche le nom et le lien Google Maps (sans notation)
  await p.locator(".maps-lists-view .leaflet-interactive").first().click();
  const card = p.locator(".maps-selected-card");
  await expect(card).toBeVisible();
  await expect(
    card.getByRole("heading", { name: "Café Bukchon", exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("link", { name: "Ouvrir dans Google Maps", exact: true }),
  ).toHaveAttribute("href", "https://www.google.com/maps?cid=1001");

  // Bascule vers « Gnouf à faire »
  await p.getByRole("tab", { name: /Gnouf à faire 1/ }).click();
  await expect(
    p.locator(".maps-lists-view .leaflet-interactive"),
  ).toHaveCount(1);
  await p.locator(".maps-lists-view .leaflet-interactive").first().click();
  await expect(
    card.getByRole("heading", { name: "Parc Hangang", exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("link", { name: "Ouvrir dans Google Maps", exact: true }),
  ).toHaveAttribute("href", "https://www.google.com/maps?cid=2001");

  // Actualisation de Gnouf avec un nouveau lieu + un doublon : pas de doublon, pas de perte
  await p.getByRole("button", { name: "Actualiser", exact: true }).click();
  await p
    .getByLabel("Importer des listes Google Maps", { exact: true })
    .setInputFiles([
      {
        name: "Gnouf.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          [
            "Title,URL,Latitude,Longitude",
            "Café Bukchon,https://www.google.com/maps?cid=1001,37.5826,126.9830",
            "Hongdae Street,https://www.google.com/maps?cid=1003,37.5563,126.9220",
          ].join("\n"),
        ),
      },
    ]);
  await expect(p.locator(".maps-preview")).toContainText("1 nouveau(x)");
  await p
    .getByRole("button", { name: "Importer ces lieux", exact: true })
    .click();

  await expect(p.getByRole("tab", { name: /Gnouf 3/ })).toBeVisible();
  await expect(p.getByRole("tab", { name: /Gnouf à faire 1/ })).toBeVisible();
  const d = await state(p);
  expect(d.maps.places).toHaveLength(4);
  expect(d.geoEvents).toHaveLength(0);
});

test("Cache temporaire Places et jetons exclus des sauvegardes ZIP", async ({
  page: p,
}) => {
  await mockTiles(p);
  await p.goto(origin);
  await nav(p, "Carte");
  await p.getByRole("button", { name: "Actualiser", exact: true }).click();
  await p
    .getByLabel("Importer des listes Google Maps", { exact: true })
    .setInputFiles([
      {
        name: "Gnouf.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Title,URL\nTour Namsan,https://www.google.com/maps/place/?query_place_id=ChIJTestPlaceId123\n",
        ),
      },
    ]);
  await p
    .getByRole("button", { name: "Importer ces lieux", exact: true })
    .click();

  // Injection de coordonnées temporaires dans le cache Dexie (simulant un enrichissement Places)
  await p.evaluate(async () => {
    const { db } = await import("/src/store.ts");
    await db
      .table("integrations")
      .put({ token: "secret-device-token" }, "maps-session");
    await db.table("coordinates").put({
      placeId: "ChIJTestPlaceId123",
      lat: 37.551169,
      lng: 126.988227,
      acquiredAt: Date.now(),
      expiresAt: Date.now() + 86400000,
      attribution: [],
    });
  });

  // Vérifier que l'export ZIP ne contient ni le token ni les coordonnées temporaires Places
  await p.locator(".gear").click();
  const download = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const reader = new ZipReader(
    new Uint8ArrayReader(fs.readFileSync(await (await download).path())),
  );
  const entries = await reader.getEntries();
  const json = await entries
    .find((e) => e.filename === "gnouf.json")
    .getData(new TextWriter());
  await reader.close();
  expect(json).not.toContain("secret-device-token");
  expect(json).not.toContain("37.551169");
  expect(JSON.parse(json).maps.places).toHaveLength(1);
});

test("PWA hors connexion : import CSV et listes préservés après rechargement", async ({
  page: p,
  context,
}) => {
  await mockTiles(p);
  await p.goto("http://127.0.0.1:4174/Korea/");
  await p.locator(".gear").click();
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();

  await context.setOffline(true);
  await p.reload();
  await nav(p, "Carte");
  await p.getByRole("button", { name: "Actualiser", exact: true }).click();
  await p
    .getByLabel("Importer des listes Google Maps", { exact: true })
    .setInputFiles([
      {
        name: "Gnouf.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Title,URL,Latitude,Longitude\nTour Namsan,https://www.google.com/maps?cid=3001,37.5512,126.9882\n",
        ),
      },
    ]);
  await p
    .getByRole("button", { name: "Importer ces lieux", exact: true })
    .click();
  await expect(p.getByRole("tab", { name: /Gnouf 1/ })).toBeVisible();

  await p.reload();
  await nav(p, "Carte");
  await expect(p.getByRole("tab", { name: /Gnouf 1/ })).toBeVisible();
});
