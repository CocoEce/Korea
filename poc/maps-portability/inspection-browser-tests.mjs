import test from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { expect } from "@playwright/test";
import { parseCollection, simulateSync } from "./analyze.mjs";
import { describeCollection } from "./inspect.mjs";

const origin = "http://localhost:8765";
async function localBrowser(engine, use) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 900 },
    });
    const errors = [],
      external = [],
      writes = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (request.method() !== "GET") writes.push(request.method());
    });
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
    await use(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(
      external,
      [],
      "Aucun appel Google ou service d'enrichissement",
    );
    assert.deepEqual(writes, [], "La consultation n'effectue que des lectures");
  } finally {
    await browser.close();
  }
}

for (const [name, engine] of [
  ["Chromium", chromium],
  ["WebKit", webkit],
]) {
  test(
    name +
      " : sept collections locales, fiches, CSV et absence réelle de GPS sans nouvel export",
    async () => {
      await localBrowser(engine, async (page) => {
        const before = await (
          await page.request.get(origin + "/api/status")
        ).json();
        assert.equal(before.localOnly, true);
        const collections = before.runs.at(-1).collections;
        assert.ok(collections.length > 0);
        await page.goto(origin);
        await expect(page.locator("#detail")).toBeVisible();
        for (const collection of collections) {
          await page.locator("#lists").selectOption(collection.id);
          await expect(page.locator("#list-name")).toHaveText(collection.name);
          const detail = await (
            await page.request.get(origin + "/api/collections/" + collection.id)
          ).json();
          await expect(page.locator("article.place")).toHaveCount(
            detail.places.length,
          );
          await expect(page.locator("#fields tr")).toHaveCount(
            detail.columns.length,
          );
          await expect(page.locator("#map-count")).toContainText(
            `${detail.summary.unpositionable} sans coordonnées`,
          );
          await expect(
            page.locator("#map path.leaflet-interactive"),
          ).toHaveCount(detail.summary.positioned);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        const after = await (
          await page.request.get(origin + "/api/status")
        ).json();
        assert.equal(after.runs.length, before.runs.length);
        assert.equal(after.runs.at(-1).startedAt, before.runs.at(-1).startedAt);
      });
    },
  );
  test(
    name +
      " : marqueurs GPS, notes sûres, filtres et suppressions avec deux snapshots fictifs",
    async () => {
      await localBrowser(engine, async (page) => {
        const previous = parseCollection(
          "Saved/Fixture.csv",
          "Title,Note,URL,Comment,Latitude,Longitude\nConnu,note avant,https://www.google.com/maps?cid=1,,0,0\nRetiré,note conservée,https://www.google.com/maps?cid=2,,37,127\n",
        );
        const current = parseCollection(
          "Saved/Fixture.csv",
          "Title,Note,URL,Comment,Latitude,Longitude\nConnu,<img src=x onerror=alert(1)>,https://www.google.com/maps?cid=1,commentaire distinct,0,0\nNouveau,note ajoutée,https://www.google.com/maps?cid=3,,48.5,2.2\nSans position,,https://maps.app.goo.gl/fixture,,,\n",
        );
        const detail = {
          ...describeCollection(
            current,
            previous,
            simulateSync(null, previous, 1).state,
          ),
          snapshot: { at: 2, previousAt: 1 },
        };
        await page.route(origin + "/api/status", (route) =>
          route.fulfill({
            json: {
              authorized: true,
              localOnly: true,
              phase: "READY",
              csrf: "fixture",
              runs: [
                {
                  startedAt: 2,
                  archives: 1,
                  collections: [
                    { id: current.id, name: current.name, rows: 3 },
                  ],
                },
              ],
            },
          }),
        );
        await page.route(origin + "/api/collections/" + current.id, (route) =>
          route.fulfill({ json: detail }),
        );
        await page.goto(origin);
        await expect(page.locator("article.place")).toHaveCount(4);
        await expect(page.locator("#map path.leaflet-interactive")).toHaveCount(
          3,
        );
        await expect(page.locator("#map-count")).toHaveText(
          "3 lieux positionnables · 1 sans coordonnées",
        );
        await expect(page.locator("#places")).toContainText(
          "<img src=x onerror=alert(1)>",
        );
        await expect(page.locator("#places img")).toHaveCount(0);
        await expect(page.locator("#places")).toContainText(
          "commentaire distinct",
        );
        await page
          .locator("#places details")
          .first()
          .locator("summary")
          .click();
        await expect(
          page.locator("#places details").first().locator("table"),
        ).toBeVisible();
        const href = await page
          .locator("#places a")
          .first()
          .getAttribute("href");
        assert.equal(new URL(href).hostname, "www.google.com");
        await page.locator("#map path.leaflet-interactive").first().click();
        await expect(page.locator(".leaflet-popup-content")).toContainText(
          "Connu",
        );
        await page.locator("#status-filter").selectOption("removed");
        await expect(page.locator("article.place")).toHaveCount(1);
        await expect(page.locator("#places")).toContainText("note conservée");
        await expect(page.locator("#map path.leaflet-interactive")).toHaveCount(
          1,
        );
        await page.locator("#status-filter").selectOption("all");
        await page.locator("#filter").fill("note ajoutée");
        await expect(page.locator("article.place")).toHaveCount(1);
        await expect(page.locator("#map path.leaflet-interactive")).toHaveCount(
          1,
        );
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
      });
    },
  );
}
