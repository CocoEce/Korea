import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";

test.use({ viewport: { width: 390, height: 844 } });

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

const fakeGoogleMapsScript = `
(() => {
  class FakeBounds {
    constructor() { this.pts = []; }
    extend(pt) { this.pts.push(pt); }
  }
  class FakeMap {
    constructor(el, opts) {
      this.el = el;
      this.zoom = opts.zoom || 11;
      this.listeners = {};
      window.__lastFakeGoogleMap = this;
      setTimeout(() => this.emit("idle"), 0);
    }
    getZoom() { return this.zoom; }
    setZoom(z) { this.zoom = z; this.emit("zoom_changed"); }
    setCenter() {}
    fitBounds(bounds) {
      if (bounds && bounds.pts && bounds.pts.length <= 2 && this.zoom < 16) {
        this.zoom = 17;
        this.emit("zoom_changed");
      }
    }
    addListener(event, fn) {
      (this.listeners[event] ||= []).push(fn);
      return { remove: () => {} };
    }
    emit(event) {
      for (const fn of this.listeners[event] || []) fn();
    }
  }
  class FakeAdvancedMarker {
    constructor({ map, content }) {
      this.content = content;
      if (map && content) map.el.appendChild(content);
    }
    set map(v) {
      if (v === null && this.content) this.content.remove();
    }
  }
  window.google = {
    maps: {
      Map: FakeMap,
      LatLngBounds: FakeBounds,
      marker: { AdvancedMarkerElement: FakeAdvancedMarker },
    },
  };
  if (typeof window.__gnoufMapsReady === "function") {
    window.__gnoufMapsReady();
  }
})();
`;

test("État initial déconnecté : mise en page épurée, bouton Connecter Google Maps visible", async ({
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

test("Google Maps JS : marqueurs vert/orange, clusters au dézoom, fiche flottante, ZIP et expiration", async ({
  page: p,
}) => {
  await mockTiles(p);
  const now = Date.now();
  let phase = "connected";
  let coordCalls = 0;

  await p.route("**/maps-config.json", (r) =>
    r.fulfill({
      status: 200,
      json: {
        backendUrl: "",
        browserKey: "fictitious-browser-only-key",
        mapId: "DEMO_MAP_ID",
      },
    }),
  );
  await p.route("https://maps.googleapis.com/maps/api/js**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: fakeGoogleMapsScript,
    }),
  );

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
                    name: "Salon Hanok Bukchon",
                    url: "https://www.google.com/maps?cid=1002",
                  },
                  {
                    cid: "1003",
                    name: "Plage Haeundae Busan",
                    url: "https://www.google.com/maps?cid=1003",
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
      for (const item of body.places) {
        if (item.url.includes("cid=1001")) {
          coordinates.push({
            id: item.id,
            placeId: "ChIJBukchon1",
            lat: 37.5826,
            lng: 126.983,
            acquiredAt: now,
            expiresAt: now + 7 * 86400000,
            attribution: [],
          });
        } else if (item.url.includes("cid=1002")) {
          // Très proche de Bukchon 1 -> regroupé en cluster au dézoom (zoom 11)
          coordinates.push({
            id: item.id,
            placeId: "ChIJBukchon2",
            lat: 37.5827,
            lng: 126.9831,
            acquiredAt: now,
            expiresAt: now + 7 * 86400000,
            attribution: [],
          });
        } else if (item.url.includes("cid=1003")) {
          coordinates.push({
            id: item.id,
            placeId: "ChIJBusan",
            lat: 35.1587,
            lng: 129.1604,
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
        }
      }
      return r.fulfill({ status: 200, json: { coordinates, failures: [] } });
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
  await expect(p.getByText(/Compte Google connecté/)).toBeVisible();
  await expect(p.locator('[data-engine="google-maps"]')).toBeVisible();

  // Clic sur « Synchroniser mes listes »
  await p
    .getByRole("button", { name: "Synchroniser mes listes", exact: true })
    .click();

  await expect(p.getByRole("tab", { name: /Gnouf 3/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(p.getByRole("tab", { name: /Gnouf à faire 1/ })).toBeVisible();
  await expect(p.getByText(/Dernière synchronisation :/)).toBeVisible();
  expect(coordCalls).toBe(1);

  // Au zoom initial (11), les 2 lieux proches de Bukchon forment un cluster "2" et Busan est un pin vert individuel
  await expect(p.locator(".gnouf-cluster--primary")).toHaveCount(1);
  await expect(p.locator(".gnouf-cluster--primary")).toHaveText("2");
  await expect(p.locator(".gnouf-pin--primary")).toHaveCount(1);

  // Clic sur le cluster -> zoom avant et séparation des marqueurs individuels (sans bulle InfoWindow native)
  await p.locator(".gnouf-cluster--primary").click();
  await expect(p.locator(".gnouf-pin--primary")).toHaveCount(3);

  // Clic sur « Café Bukchon » -> marqueur mis en avant + fiche flottante en bas de la carte
  const bukchonPin = p.getByRole("button", { name: "Café Bukchon", exact: true });
  await bukchonPin.click();
  await expect(bukchonPin).toHaveClass(/is-selected/);

  const card = p.locator(".maps-selected-card");
  await expect(card).toBeVisible();
  await expect(
    card.getByRole("heading", { name: "Café Bukchon", exact: true }),
  ).toBeVisible();
  await expect(card.locator(".maps-badge")).toHaveText("Gnouf");
  await expect(
    card.getByRole("link", { name: "Ouvrir dans Google Maps" }),
  ).toHaveAttribute("href", "https://www.google.com/maps?cid=1001");

  // Fermeture discrète de la fiche
  await card
    .getByRole("button", { name: "Fermer la fiche du lieu", exact: true })
    .click();
  await expect(card).toHaveCount(0);

  // Bascule vers « Gnouf à faire » -> marqueur orange doux (.gnouf-pin--secondary)
  await p.getByRole("tab", { name: /Gnouf à faire 1/ }).click();
  await expect(p.locator(".gnouf-pin--secondary")).toHaveCount(1);
  await p.locator(".gnouf-pin--secondary").click();
  await expect(
    card.getByRole("heading", { name: "Parc Hangang", exact: true }),
  ).toBeVisible();
  await expect(card.locator(".maps-badge.secondary")).toHaveText("Gnouf à faire");
  await expect(
    card.getByRole("link", { name: "Ouvrir dans Google Maps" }),
  ).toHaveAttribute("href", "https://www.google.com/maps?cid=2001");

  // Bouton flottant Recentrer présent
  await expect(
    p.getByRole("button", { name: "Recentrer", exact: true }),
  ).toBeVisible();

  // Export ZIP : ni le jeton ni les coordonnées temporaires Places ne sont exportés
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
  expect(JSON.parse(json).maps.places).toHaveLength(4);

  // Expiration du consentement : les lieux synchronisés restent conservés
  phase = "expired";
  await p.reload();
  await nav(p, "Carte");
  await expect(p.getByRole("alert")).toContainText(/expiré/);
  expect((await state(p)).maps.places).toHaveLength(4);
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
