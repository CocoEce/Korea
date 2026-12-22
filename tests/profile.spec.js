import { test, expect } from "@playwright/test";
test.use({
  viewport: { width: 375, height: 812 },
  timezoneId: "America/New_York",
});
const url = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const shortcut = (p, name) =>
  p
    .locator(".profile-shortcuts")
    .getByRole("button", { name: new RegExp(name) });
const close = (p) =>
  p.getByRole("button", { name: "Fermer le panneau", exact: true }).click();
const data = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());

test("Profil à l’ouverture : scène mobile entière, jour/nuit Séoul et cibles tactiles", async ({
  page: p,
}, info) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.clock.setFixedTime(new Date("2026-12-21T03:00:00Z"));
  await p.goto(url);
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-period",
    "day",
  );
  await expect(p.locator(".avatar-name")).toHaveText("Tourisgnouf");
  await expect(p.locator(".album")).toHaveCount(0);
  for (const size of [
    [320, 568],
    [375, 812],
    [390, 844],
    [430, 932],
  ]) {
    await p.setViewportSize({ width: size[0], height: size[1] });
    await expect
      .poll(() =>
        p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight + 1,
        ),
      )
      .toBe(true);
    const targets = await p
      .locator(
        "nav button, .profile-shortcuts button, .global-search-trigger button",
      )
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [r.width, r.height];
        }),
      );
    expect(targets.every(([w, h]) => w >= 44 && h >= 44)).toBe(true);
  }
  await p.setViewportSize({ width: 375, height: 812 });
  await expect(p.locator(".room img")).toHaveCSS("object-fit", "contain");
  await expect(p.locator(".avatar-breathe")).toHaveCSS(
    "animation-name",
    "none",
  );
  await p.screenshot({ path: info.outputPath("profil-jour.png") });
  await p.clock.setFixedTime(new Date("2026-12-21T13:00:00Z"));
  await p.reload();
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-period",
    "night",
  );
  await p.screenshot({ path: info.outputPath("profil-nuit.png") });
});

test("Albums : focus modal, neuf tampons conservés, évolutions obtenues seulement, aucune écriture", async ({
  page: p,
}, info) => {
  await p.goto(url);
  const before = await data(p);
  await shortcut(p, "Tampons").click();
  await expect(
    p.getByRole("dialog", { name: "Album de tampons" }),
  ).toBeVisible();
  await expect(p.locator(".album button")).toHaveCount(9);
  await p.screenshot({
    path: info.outputPath("album-tampons.png"),
    animations: "disabled",
  });
  await p.keyboard.press("Escape");
  await expect(shortcut(p, "Tampons")).toBeFocused();
  await shortcut(p, "Statistiques").click();
  await expect(p.locator(".stats-grid")).toBeVisible();
  await p.keyboard.press("Shift+Tab");
  expect(
    await p.evaluate(() => !!document.activeElement?.closest("dialog")),
  ).toBe(true);
  await close(p);
  await shortcut(p, "Évolutions").click();
  await expect(p.locator(".avatar-history figure")).toHaveCount(1);
  await expect(p.locator(".avatar-history")).toHaveText(/Tourisgnouf/);
  await expect(p.locator(".avatar-history")).not.toContainText("Bibimgnouf");
  await close(p);
  expect(await data(p)).toEqual(before);
  await p
    .getByRole("button", { name: "Recherche globale", exact: true })
    .click();
  await expect(p.getByRole("searchbox")).toBeFocused();
  // Simulated visual viewport, not a physical iOS keyboard test.
  await p.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      configurable: true,
      value: 500,
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(p.locator("html")).toHaveAttribute("data-keyboard", "true");
  await expect
    .poll(async () => {
      const box = await p.locator(".sheet-surface").boundingBox();
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(501);
  await p.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await p.keyboard.press("Escape");
  await expect(
    p.getByRole("button", { name: "Recherche globale", exact: true }),
  ).toBeFocused();
  await nav(p, "Réglages");
  await expect(
    p.getByRole("button", { name: "Exporter ma sauvegarde", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByText("Vérifier le catalogue", { exact: true }),
  ).not.toBeVisible();
  await p.getByText("Réglages avancés", { exact: true }).click();
  await expect(
    p.getByText("Vérifier le catalogue", { exact: true }),
  ).toBeVisible();
});

test("Animations : trois réactions, pause sous panneau et onglet masqué, réduction des mouvements", async ({
  page: p,
}) => {
  await p.goto(url);
  for (const n of [1, 2, 0]) {
    await p.getByRole("button", { name: "Jouer avec la figurine" }).click();
    await expect(p.locator(".room img")).toHaveClass(
      new RegExp("reaction-" + n),
    );
  }
  await shortcut(p, "Statistiques").click();
  await expect(p.locator(".avatar-breathe")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await close(p);
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-animating",
    "false",
  );
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(p.locator(".profile-scene")).toHaveAttribute(
    "data-animating",
    "true",
  );
  await nav(p, "Quêtes");
  await expect(p.locator(".avatar-breathe")).toHaveCount(0);
  await nav(p, "Profil");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await expect(p.locator(".avatar-breathe")).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("Navigation : conserve le défilement et les filtres de Souvenirs entre onglets", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 568 });
  await p.goto(url);
  await nav(p, "Quêtes");
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const y = await p.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  await nav(p, "Profil");
  await expect.poll(() => p.evaluate(() => scrollY)).toBe(0);
  await nav(p, "Quêtes");
  await expect.poll(() => p.evaluate(() => scrollY)).toBe(y);
  await nav(p, "Souvenirs");
  await p.getByRole("button", { name: "Top", exact: true }).click();
  await nav(p, "Profil");
  await nav(p, "Souvenirs");
  await expect(p.getByRole("button", { name: "Top", exact: true })).toHaveClass(
    /on/,
  );
});
