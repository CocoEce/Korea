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

test("État initial déconnecté : bouton Connecter Google Maps visible, aucun import manuel imposé", async ({
  page: p,
}) => {
  await mockTiles(p);
  await p.route("**/api/maps/health", (r) =>
    r.fulfill({
      status: 200,
      json: {
        ok: true,
        oauthConfigured: false,
        placesConfigured: false,
        requiresSetupCode: false,
      },
    }),
  );
  await p.goto(origin);
  await nav(p, "Carte");

  await expect(
    p.getByRole("button", { name: "Connecter Google Maps", exact: true }).first(),
  ).toBeVisible();
  await expect(p.getByRole("tab", { name: /Gnouf 0/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(p.getByRole("tab", { name: /Gnouf à faire 0/ })).toBeVisible();
  await expect(
    p.getByText(/Configuration OAuth Google requise sur le backend/),
  ).toBeVisible();
  await expect(p.locator('input[type="file"]')).toHaveCount(0);
});

test("Synchronisation OAuth simulée : Gnouf + Gnouf à faire, coordonnées, marqueurs, ZIP et expiration", async ({
  page: p,
}) => {
  await mockTiles(p);
  const now = Date.now();
  let phase = "connected";
  let coordCalls = 0;

  await p.route("**/api/maps/**", async (r) => {
    const pathname = new URL(r.request().url()).pathname;
    if (pathname.endsWith("/health")) {
      return r.fulfill({
        status: 200,
        json: {
          ok: true,
          oauthConfigured: true,
          placesConfigured: true,
          requiresSetupCode: false,
        },
      });
    }
    if (pathname.endsWith("/status")) {
      if (phase === "expired") {
        return r.fulfill({
          status: 401,
          json: { error: "GOOGLE_CONSENT_EXPIRED" },
        });
      }
      return r.fulfill({
        status: 200,
        json: {
          phase,
          receipt: phase === "ready" ? "job-mock-1" : null,
          error: null,
          nextAllowedAt: phase === "ready" ? now + 86400000 : null,
          lastExportAt: phase === "ready" ? now : null,
          grantExpiresAt: now + 7 * 86400000,
          placesConfigured: true,
          canSync: phase === "connected",
        },
      });
    }
    if (pathname.endsWith("/sync")) {
      phase = "ready";
      return r.fulfill({
        status: 200,
        json: {
          phase: "ready",
          receipt: "job-mock-1",
          error: null,
          nextAllowedAt: now + 86400000,
          lastExportAt: now,
          grantExpiresAt: now + 7 * 86400000,
          placesConfigured: true,
          canSync: false,
        },
      });
    }
    if (pathname.endsWith("/snapshot")) {
      return r.fulfill({
        status: 200,
        json: {
          snapshot: {
            connectionId: "conn-1",
            id: "job-mock-1",
            generation: 1,
            at: now,
            complete: true,
            origin: "google-export",
            lists: [
              {
                id: "maps-gnouf",
                sourceName: "Gnouf",
                items: [
                  {
                    cid: "1001",
                    name: "Café Bukchon",
                    url: "https://www.google.com/maps?cid=1001",
                  },
                  {
                    cid: "1002",
                    name: "Lieu sans position",
                    url: "https://www.google.com/maps?cid=1002",
                  },
                ],
              },
              {
                id: "maps-gnouf-a-faire",
                sourceName: "Gnouf à faire",
                items: [
                  {
                    cid: "2001",
                    name: "Parc Hangang",
                    url: "https://www.google.com/maps?cid=2001",
                  },
                ],
              },
            ],
          },
        },
      });
    }
    if (pathname.endsWith("/coordinates")) {
      coordCalls++;
      const body = r.request().postDataJSON();
      const coordinates = [];
      const failures = [];
      for (const item of body.places) {
        if (item.url.includes("cid=1001")) {
          coordinates.push({
            id: item.id,
            placeId: "ChIJBukchon",
            lat: 37.5826,
            lng: 126.983,
            acquiredAt: now,
            expiresAt: now + 7 * 86400000,
            attribution: [],
          });
        } else if (item.url.includes("cid=2001")) {
          coordinates.push({
            id: item.id,
            placeId: "ChIJHangang",
            lat: 37.5283,
            lng: 126.9342,
            acquiredAt: now,
            expiresAt: now + 7 * 86400000,
            attribution: [],
          });
        } else {
          failures.push({ id: item.id, error: "PLACE_ID_UNRESOLVED" });
        }
      }
      return r.fulfill({ status: 200, json: { coordinates, failures } });
    }
    return r.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
  });

  await p.goto(origin);
  // Simuler la session obtenue après retour OAuth (/pair)
  await p.evaluate(async () => {
    const { db } = await import("/src/store.ts");
    await db
      .table("integrations")
      .put({ token: "mock-device-session-token-1234567890" }, "maps-session");
  });

  await nav(p, "Carte");
  await expect(p.getByText("Compte Google connecté")).toBeVisible();

  // Clic sur « Synchroniser mes listes »
  await p
    .getByRole("button", { name: "Synchroniser mes listes", exact: true })
    .click();

  await expect(p.getByRole("tab", { name: /Gnouf 2/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(p.getByRole("tab", { name: /Gnouf à faire 1/ })).toBeVisible();
  await expect(p.getByText(/Dernière synchronisation :/)).toBeVisible();
  expect(coordCalls).toBe(1);

  // Marqueur sur Gnouf + attribution Places EEE + fiche épurée (nom + liste + lien Google Maps)
  await expect(
    p.getByText(/Coordonnées temporaires Google Places/),
  ).toBeVisible();
  await expect(
    p.locator(".maps-lists-view .leaflet-interactive"),
  ).toHaveCount(1);
  await p.locator(".maps-lists-view .leaflet-interactive").first().click();
  const card = p.locator(".maps-selected-card");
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

  // Export ZIP : ni le jeton de session ni les coordonnées temporaires Places ne sont exportés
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
  expect(json).not.toContain("mock-device-session-token");
  expect(json).not.toContain("37.5826");
  expect(JSON.parse(json).maps.places).toHaveLength(3);

  // Expiration du consentement : les lieux synchronisés restent conservés
  phase = "expired";
  await p.reload();
  await nav(p, "Carte");
  await expect(p.getByRole("alert")).toContainText(/expiré/);
  expect((await state(p)).maps.places).toHaveLength(3);
  expect((await state(p)).geoEvents).toHaveLength(0);
});

test("Clé API Places invalide : erreur claire affichée et lieux synchronisés conservés", async ({
  page: p,
}) => {
  await mockTiles(p);
  const now = Date.now();
  await p.route("**/api/maps/**", async (r) => {
    const pathname = new URL(r.request().url()).pathname;
    if (pathname.endsWith("/health")) {
      return r.fulfill({
        status: 200,
        json: {
          ok: true,
          oauthConfigured: true,
          placesConfigured: true,
          requiresSetupCode: false,
        },
      });
    }
    if (pathname.endsWith("/status")) {
      return r.fulfill({
        status: 200,
        json: {
          phase: "ready",
          receipt: "job-bad-key",
          error: null,
          nextAllowedAt: now + 86400000,
          lastExportAt: now,
          grantExpiresAt: now + 7 * 86400000,
          placesConfigured: true,
          canSync: false,
        },
      });
    }
    if (pathname.endsWith("/snapshot")) {
      return r.fulfill({
        status: 200,
        json: {
          snapshot: {
            connectionId: "conn-1",
            id: "job-bad-key",
            generation: 1,
            at: now,
            complete: true,
            origin: "google-export",
            lists: [
              {
                id: "maps-gnouf",
                sourceName: "Gnouf",
                items: [
                  {
                    cid: "9001",
                    name: "Café Séoul",
                    url: "https://www.google.com/maps?cid=9001",
                  },
                ],
              },
            ],
          },
        },
      });
    }
    if (pathname.endsWith("/coordinates")) {
      return r.fulfill({ status: 403, json: { error: "MAPS_API_KEY_INVALID" } });
    }
    return r.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
  });

  await p.goto(origin);
  await p.evaluate(async () => {
    const { db } = await import("/src/store.ts");
    await db
      .table("integrations")
      .put({ token: "mock-device-session-token-1234567890" }, "maps-session");
  });
  await nav(p, "Carte");
  await expect(p.getByRole("tab", { name: /Gnouf 1/ })).toBeVisible();
  await expect(p.locator(".maps-notice")).toContainText(/invalide/);
  await expect(
    p.getByRole("button", { name: "Positionner", exact: true }),
  ).toBeVisible();
});

test("PWA hors connexion : listes déjà synchronisées consultables sans réseau", async ({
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
  await expect(p.getByText(/Mode hors connexion/)).toBeVisible();
  await expect(p.getByRole("tab", { name: /Gnouf 0/ })).toBeVisible();
});
