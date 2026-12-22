import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: process.env.CHROME
    ? { executablePath: process.env.CHROME }
    : {},
});
test("Mise à jour PWA conserve les souvenirs et permet une réouverture hors ligne", async ({
  page,
  context,
}) => {
  let version = "test-v1";
  const files = new Set(
    (await readdir("dist", { recursive: true })).map((x) =>
      x.replaceAll("\\", "/"),
    ),
  );
  const server = createServer(async (req, res) => {
    try {
      const path =
        new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
      if (!files.has(path)) throw Error();
      let data = await readFile("dist/" + path);
      if (path === "sw.js")
        data = Buffer.from(
          data
            .toString()
            .replace(
              /cache = prefix \+ "[^"]+"/,
              `cache = prefix + "${version}"`,
            ),
        );
      res.writeHead(200, {
        "Content-Type": path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : path.endsWith(".html")
              ? "text/html"
              : "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  try {
    await page.goto(url);
    await page.locator(".gear").click();
    await expect(page.getByText(/Mode hors ligne prêt/)).toBeVisible();
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByText("Ajouter une expérience", { exact: true }).click();
    await page.getByLabel("Nom *").fill("Voyage conservé");
    await page.locator("button.cta").click();
    await expect(page.locator(".memory")).toHaveCount(1);
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByText("Ajouter une expérience", { exact: true }).click();
    await page
      .getByLabel("Nom *", { exact: true })
      .fill("Brouillon pendant mise à jour");
    await page
      .locator("input[type=file]:not([capture])")
      .setInputFiles("public/icon180.png");
    await expect(
      page.getByText("Brouillon enregistré sur cet appareil", { exact: true }),
    ).toBeVisible();
    version = "test-v2";
    await page.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      await r.update();
    });
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            !!(await navigator.serviceWorker.getRegistration()).waiting,
        ),
      )
      .toBeTruthy();
    await expect(page.getByLabel("Nom *", { exact: true })).toHaveValue(
      "Brouillon pendant mise à jour",
    );
    await expect(
      page.getByRole("button", { name: "Mettre à jour", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Mettre à jour", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Mettre à jour", exact: true })
      .click();
    await expect(page.locator(".profile-page")).toBeVisible();
    await page.getByRole("button", { name: "Quêtes", exact: true }).click();
    await page.getByRole("button", { name: /^Brouillons \(/ }).click();
    await expect(
      page.getByRole("button", {
        name: /^Brouillon · Brouillon pendant mise à jour/,
      }),
    ).toBeVisible();
    await page.close();
    const next = await context.newPage();
    await next.goto(url);
    await expect
      .poll(() =>
        next.evaluate(async () =>
          (await caches.keys()).some((k) => k.endsWith("test-v2")),
        ),
      )
      .toBeTruthy();
    await context.setOffline(true);
    await next.reload();
    await next.getByRole("button", { name: "Souvenirs", exact: true }).click();
    await expect(
      next.getByText("Voyage conservé", { exact: true }),
    ).toBeVisible();
    await next.getByRole("button", { name: "Quêtes", exact: true }).click();
    await next.getByRole("button", { name: /^Brouillons \(/ }).click();
    await next
      .getByRole("button", {
        name: /^Brouillon · Brouillon pendant mise à jour/,
      })
      .click();
    await expect(next.getByLabel("Nom *", { exact: true })).toHaveValue(
      "Brouillon pendant mise à jour",
    );
    await expect(next.locator(".thumbPhoto img")).toBeVisible();
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
