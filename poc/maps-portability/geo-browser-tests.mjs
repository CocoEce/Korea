import test from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { expect } from "@playwright/test";
import { parseCollection } from "./analyze.mjs";
import { describeCollection } from "./inspect.mjs";

const origin = "http://localhost:8765";
for (const [label, engine] of [
  ["Chromium", chromium],
  ["WebKit", webkit],
]) {
  test(
    label +
      " : résultat géographique fictif, attribution, compteur et contrôle visuel local",
    async () => {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({
          viewport: { width: 1200, height: 900 },
        });
        const errors = [],
          external = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const collection = parseCollection(
          "Saved/Fixture.csv",
          "Title,URL\n" +
            Array.from(
              { length: 8 },
              (_, i) =>
                `Lieu fictif ${i},https://www.google.com/maps?cid=${i + 1}`,
            ).join("\n"),
        );
        const base = describeCollection(collection);
        const geo = {
          phase: "COMPLETE",
          collectionId: collection.id,
          billingMode: "demo",
          apiRequests: 9,
          resolutionRequests: 1,
          detailsRequests: 8,
          estimatedPaidUSD: 0,
          positioned: 8,
          successRate: 100,
          resolved: 8,
          visuallyConfirmed: 0,
        };
        const view = {
          ...base,
          snapshot: { at: 1 },
          geo,
          places: base.places.map((p, index) => ({
            ...p,
            lat: 45 + index / 10,
            lng: 2 + index / 10,
            coordinateSource: "google-places",
            coordinateExpiresAt: Date.now() + 86400000,
            attributions: [],
            geo: {
              index,
              placeId: "ChIJfixture" + index,
              phase: "POSITIONED",
              verification: "PENDING",
            },
          })),
        };
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin === origin) return route.continue();
          if (url.hostname === "tile.openstreetmap.org")
            return route.fulfill({
              contentType: "image/png",
              body: Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5mUAAAAASUVORK5CYII=",
                "base64",
              ),
            });
          external.push(url.hostname);
          return route.abort();
        });
        await page.route(origin + "/api/status", (route) =>
          route.fulfill({
            json: {
              authorized: true,
              localOnly: true,
              csrf: "fixture",
              geo,
              runs: [
                {
                  startedAt: 1,
                  archives: 1,
                  collections: [
                    { id: collection.id, name: collection.name, rows: 8 },
                  ],
                },
              ],
            },
          }),
        );
        await page.route(
          origin + "/api/collections/" + collection.id,
          (route) => route.fulfill({ json: view }),
        );
        let verified = 0;
        await page.route(origin + "/api/geo/verify", (route) => {
          const input = route.request().postDataJSON();
          assert.deepEqual(input, { index: 0, verdict: "CONFIRMED" });
          view.places[0].geo.verification = "CONFIRMED";
          geo.visuallyConfirmed = 1;
          verified++;
          return route.fulfill({ json: { ok: true } });
        });
        await page.goto(origin);
        await expect(page.locator("#geo-summary")).toContainText(
          "8 / 8 lieux positionnés (100 %)",
        );
        await expect(page.locator("#geo-summary")).toContainText(
          "9 requêtes API",
        );
        await expect(page.locator("#geo-key-form")).toBeHidden();
        await expect(page.locator("#map path.leaflet-interactive")).toHaveCount(
          8,
        );
        await expect(
          page.locator("#map .leaflet-control-attribution"),
        ).toContainText("Google Maps");
        await expect(page.locator("article.place").first()).toContainText(
          "Google Maps · Places Essentials",
        );
        await expect(
          page
            .locator("article.place")
            .first()
            .getByRole("link", { name: "Lieu résolu Google Maps ↗" }),
        ).toHaveAttribute("href", /query_place_id=ChIJfixture0/);
        await page
          .getByRole("button", { name: "Correspondance correcte", exact: true })
          .first()
          .click();
        await expect(page.locator("article.place").first()).toContainText(
          "Correspondance visuelle confirmée",
        );
        assert.equal(verified, 1);
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        assert.deepEqual(errors, []);
        assert.deepEqual(external, []);
      } finally {
        await browser.close();
      }
    },
  );
}
