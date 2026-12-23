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
  await p.route("**/api/maps/resolve-coordinates", (r) =>
    r.fulfill({ status: 503, json: { error: "RESOLVER_KEY_MISSING" } }),
  );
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
    .getByRole("button", { name: "Importer et positionner", exact: true })
    .click();
  await p.getByRole("button", { name: "Voir la carte", exact: true }).click();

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
    .getByRole("button", { name: "Importer et positionner", exact: true })
    .click();
  await p.getByRole("button", { name: "Voir la carte", exact: true }).click();

  await expect(p.getByRole("tab", { name: /Gnouf 3/ })).toBeVisible();
  await expect(p.getByRole("tab", { name: /Gnouf à faire 1/ })).toBeVisible();
  const d = await state(p);
  expect(d.maps.places).toHaveLength(4);
  expect(d.geoEvents).toHaveLength(0);
});

test("Résolution automatique URL → Place ID → Coordonnées à l'import et exclusion des ZIP", async ({
  page: p,
}) => {
  await mockTiles(p);
  let resolverCalls = 0;
  await p.route("**/api/maps/resolve-coordinates", async (r) => {
    resolverCalls++;
    const body = r.request().postDataJSON();
    const now = Date.now();
    const coordinates = [];
    const failures = [];
    for (const item of body.places) {
      if (item.url.includes("cid=5001")) {
        coordinates.push({
          id: item.id,
          placeId: "ChIJNamsanMock",
          lat: 37.551169,
          lng: 126.988227,
          acquiredAt: now,
          expiresAt: now + 7 * 86400000,
          attribution: [],
        });
      } else {
        failures.push({ id: item.id, error: "PLACE_ID_UNRESOLVED" });
      }
    }
    await r.fulfill({ status: 200, json: { coordinates, failures } });
  });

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
          [
            "Title,URL",
            "Tour Namsan,https://www.google.com/maps?cid=5001",
            "Lieu introuvable,https://www.google.com/maps?cid=5002",
          ].join("\n"),
        ),
      },
    ]);
  await p
    .getByRole("button", { name: "Importer et positionner", exact: true })
    .click();

  await expect(p.locator(".maps-summary")).toContainText(
    "1 lieu positionné sur la carte",
  );
  await expect(p.locator(".maps-summary")).toContainText(
    "1 lieu introuvable dans Google Maps",
  );
  await p.getByRole("button", { name: "Voir la carte", exact: true }).click();

  expect(resolverCalls).toBe(1);
  await expect(
    p.locator(".maps-lists-view .leaflet-interactive"),
  ).toHaveCount(1);
  await p.locator(".maps-lists-view .leaflet-interactive").first().click();
  await expect(
    p.locator(".maps-selected-card").getByRole("heading", { name: "Tour Namsan" }),
  ).toBeVisible();

  // Vérifier que les coordonnées temporaires Places sont absentes de la sauvegarde ZIP permanente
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
  expect(json).not.toContain("37.551169");
  expect(JSON.parse(json).maps.places).toHaveLength(2);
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
    .getByRole("button", { name: "Importer et positionner", exact: true })
    .click();
  await p.getByRole("button", { name: "Voir la carte", exact: true }).click();
  await expect(p.getByRole("tab", { name: /Gnouf 1/ })).toBeVisible();

  await p.reload();
  await nav(p, "Carte");
  await expect(p.getByRole("tab", { name: /Gnouf 1/ })).toBeVisible();
});
