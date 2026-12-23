import test from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

// Aucun appel à Google : intercepter la redirection sans accorder de consentement.
for (const [name, engine] of [
  ["Chromium", chromium],
  ["WebKit", webkit],
]) {
  test(
    name +
      " : formulaire local valide, redirection OAuth et origine étrangère refusée",
    async () => {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage();
        const origin = "http://localhost:8765";
        const requests = [],
          responses = [];
        await page.route("https://accounts.google.com/**", (route) =>
          route.fulfill({
            status: 200,
            contentType: "text/html",
            body: "<p>Redirection OAuth interceptée, aucun appel Google.</p>",
          }),
        );
        page.on("request", (request) => {
          if (request.url() === origin + "/auth")
            requests.push({
              origin: request.headers().origin,
              csrfPresent: !!new URLSearchParams(request.postData()).get(
                "csrf",
              ),
            });
        });
        page.on("response", (response) => {
          if (response.url() === origin + "/auth")
            responses.push(response.status());
        });
        const initial = await page.request.get(origin + "/api/status");
        const initialState = await initial.json();
        assert.equal(
          initialState.authorized,
          false,
          "Ce test est réservé au POC avant consentement",
        );
        await page.goto(origin);
        await page
          .getByRole("button", { name: "Autoriser avec Google", exact: true })
          .click();
        await page.waitForURL((url) => url.hostname === "accounts.google.com");
        assert.equal(requests.length, 1);
        assert.deepEqual(requests[0], { origin, csrfPresent: true });
        assert.deepEqual(responses, [303]);
        const csrf = (
          await (await page.request.get(origin + "/api/status")).json()
        ).csrf;
        const foreign = await page.request.post(origin + "/api/start", {
          headers: { Origin: "https://example.invalid", "X-POC-CSRF": csrf },
        });
        assert.equal(foreign.status(), 403);
        const missing = await page.request.post(origin + "/api/start", {
          headers: { Origin: origin },
        });
        assert.equal(missing.status(), 403);
        const after = await (
          await page.request.get(origin + "/api/status")
        ).json();
        assert.equal(after.authorized, false);
        assert.equal(after.runs.length, initialState.runs.length);
      } finally {
        await browser.close();
      }
    },
  );
}
