import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
test.use({ viewport: { width: 375, height: 812 } });
const origin = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());
async function importCSV(p) {
  await nav(p, "Carte");
  await p
    .getByRole("button", { name: "Google Maps · Gnouf", exact: true })
    .click();
  await p.getByText("Importer un export de secours", { exact: true }).click();
  await p
    .getByLabel("Importer la liste Gnouf", { exact: true })
    .setInputFiles({
      name: "Gnouf.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,URL,Note\nLieu fictif 1,https://www.google.com/maps?cid=1,Note Google fictive\nLieu fictif 2,https://www.google.com/maps?cid=2,\nLieu fictif 1,https://www.google.com/maps?cid=1,",
      ),
    });
  await p
    .getByRole("button", { name: "Importer ces lieux", exact: true })
    .click();
  await expect(p.locator(".maps-connection")).toContainText(
    "2 lieux uniques · 20 XP",
  );
}
test("Secours local : import, doublons, réimport et point de récupération", async ({
  page: p,
}) => {
  await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await p.goto(origin);
  await importCSV(p);
  expect((await state(p)).maps.lastCounts.duplicates).toBe(1);
  const initial = (await state(p)).places.map((p) => p.id);
  await p.reload();
  await importCSV(p);
  expect((await state(p)).places.map((p) => p.id)).toEqual(initial);
  expect((await state(p)).geoEvents.reduce((s, e) => s + e.delta, 0)).toBe(20);
  expect(
    await p.evaluate(async () =>
      (await import("/src/store.ts")).db.table("snapshots").count(),
    ),
  ).toBe(1);
  await expect(p.getByText(/2 lieu\(x\) sans coordonnées/)).toBeVisible();
});
test("Notes personnelles et ZIP : identités conservées, secrets et coordonnées Places exclus", async ({
  page: p,
}) => {
  await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await p.goto(origin);
  await importCSV(p);
  await p.getByRole("button", { name: "Liste", exact: true }).click();
  await p.locator("button.panel").filter({ hasText: "Lieu fictif 1" }).click();
  await p.getByLabel("Évaluer ce lieu sur 20", { exact: true }).fill("0");
  await expect(
    p.getByText("Note personnelle : 0/20", { exact: true }),
  ).toBeVisible();
  await expect(
    p.getByText("Note importée de Google Maps : Note Google fictive", {
      exact: true,
    }),
  ).toBeVisible();
  await p.evaluate(async () => {
    const { db } = await import("/src/store.ts");
    await db
      .table("integrations")
      .put(
        { token: "fake-private-device-token-not-a-google-token" },
        "maps-session",
      );
    await db
      .table("coordinates")
      .put({
        placeId: "fake-place",
        lat: 37.123456,
        lng: 127.123456,
        acquiredAt: Date.now(),
        expiresAt: Date.now() + 10000,
        attribution: [],
      });
  });
  await nav(p, "Réglages");
  const download = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Exporter ma sauvegarde", exact: true })
    .click();
  const reader = new ZipReader(
    new Uint8ArrayReader(fs.readFileSync(await (await download).path())),
  );
  const entries = await reader.getEntries(),
    json = await entries
      .find((e) => e.filename === "gnouf.json")
      .getData(new TextWriter());
  await reader.close();
  expect(json).not.toContain("fake-private-device-token");
  expect(json).not.toContain("37.123456");
  expect(JSON.parse(json).maps.records).toHaveLength(2);
  expect(JSON.parse(json).places[0].rating).toBe(0);
});
const fakeGoogle = `window.google={maps:{Map:class{constructor(el){this.el=el;}getZoom(){return 7;}addListener(n,fn){setTimeout(fn,0);return {remove(){}};}fitBounds(){}setCenter(){}setZoom(){}},LatLngBounds:class{extend(){}},InfoWindow:class{close(){}setContent(c){this.c=c;}open({map}){map.el.append(this.c);}},marker:{AdvancedMarkerElement:class{constructor({map,content}){this.content=content;map.el.append(content);}set map(v){if(v===null)this.content.remove();}addListener(n,fn){this.content.addEventListener('click',fn);}}}};window.__gnoufMapsReady();`;
test("Synchronisation et carte Google simulées : marqueur, coordonnées temporaires et erreur sans retrait", async ({
  page: p,
}) => {
  let phase = "ready",
    coordinateCalls = 0;
  await p.route("**/maps-config.json", (r) =>
    r.fulfill({
      json: {
        enabled: true,
        backendUrl: "https://maps-gnouf.test",
        browserKey: "fictitious-browser-key",
        mapId: "fictitious-map",
      },
    }),
  );
  await p.route("https://maps.googleapis.com/**", (r) =>
    r.fulfill({ contentType: "text/javascript", body: fakeGoogle }),
  );
  const at = Date.now();
  await p.route("https://maps-gnouf.test/**", (r) => {
    const path = new URL(r.request().url()).pathname,
      headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, content-type",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      };
    if (r.request().method() === "OPTIONS")
      return r.fulfill({ status: 204, headers });
    if (path === "/status")
      return r.fulfill({
        headers,
        json: {
          phase,
          receipt: "fictitious-job",
          canSync: false,
          nextAllowedAt: at + 86460000,
        },
      });
    if (path === "/snapshot")
      return r.fulfill({
        headers,
        json: {
          snapshot: {
            id: "fictitious-job",
            generation: 1,
            at,
            complete: true,
            origin: "google-export",
            lists: [
              {
                id: "maps-gnouf",
                sourceName: "Gnouf",
                items: [
                  {
                    cid: "1",
                    name: "Lieu fictif 1",
                    url: "https://www.google.com/maps?cid=1",
                    sourceNote: "",
                  },
                  {
                    cid: "2",
                    name: "Lieu fictif 2",
                    url: "https://www.google.com/maps?cid=2",
                    sourceNote: "",
                  },
                ],
              },
            ],
          },
        },
      });
    if (path === "/coordinates") {
      coordinateCalls++;
      expect(Object.keys(r.request().postDataJSON())).toEqual(["cids"]);
      return r.fulfill({
        headers,
        json: {
          coordinates: [
            {
              cid: "1",
              placeId: "fictitious-place",
              lat: 37.5,
              lng: 127,
              acquiredAt: at,
              expiresAt: at + 86400000,
              attribution: [],
            },
          ],
          failures: [{ cid: "2", error: "UNRESOLVED" }],
        },
      });
    }
    return r.fulfill({
      status: 500,
      headers,
      json: { error: "SIMULATED_NETWORK_ERROR" },
    });
  });
  await p.goto(origin);
  await expect(p.locator(".avatar-name")).toBeVisible();
  await p.evaluate(async () => {
    const { db } = await import("/src/store.ts");
    await db
      .table("integrations")
      .put(
        { token: "fictitious-private-device-authorization" },
        "maps-session",
      );
  });
  await nav(p, "Carte");
  await expect(p.locator(".maps-connection")).toContainText(
    "2 lieux uniques · 20 XP",
  );
  await expect(p.locator(".gnouf-map-pin")).toHaveCount(1);
  await p.locator(".gnouf-map-pin").click();
  await expect(
    p.getByRole("heading", { name: "Lieu fictif 1", exact: true }),
  ).toBeVisible();
  expect(coordinateCalls).toBe(1);
  expect((await state(p)).places.every((p) => p.lat === null)).toBeTruthy();
  phase = "failed";
  await p.reload();
  await nav(p, "Carte");
  await expect(p.locator(".maps-connection")).toContainText("20 XP");
  expect(
    (await state(p)).places.every((p) => p.deletedAt === undefined),
  ).toBeTruthy();
});
test("PWA hors connexion : secours CSV et carnet utilisables sans Google", async ({
  page: p,
  context,
}) => {
  await p.goto("http://127.0.0.1:4174/Korea/");
  await nav(p, "Réglages");
  await expect(p.getByText(/Mode hors ligne prêt/)).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  await importCSV(p);
  await expect(p.locator(".maps-connection")).toContainText("20 XP");
  await p.reload();
  await nav(p, "Carte");
  await expect(p.locator(".maps-connection")).toContainText("2 lieux uniques");
});
