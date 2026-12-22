import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 375, height: 812 } });
const url = "http://127.0.0.1:4175/";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
const state = (p) =>
  p.evaluate(async () => (await import("/src/store.ts")).load());
async function fixture(p) {
  await p.goto(url);
  await button(p, "Profil").waitFor();
  await p.evaluate(async () => {
    const { load, persist, resize } = await import("/src/store.ts"),
      { ledger } = await import("/src/model.ts");
    const current = await load();
    const quests = [
      { id: "me-l3-a", name: "Souvenir fictif A", c: 0 },
      { id: "me-l3-b", name: "Souvenir fictif B", c: 1 },
      { id: "me-l3-c", name: "Souvenir fictif C", c: 0 },
    ].map((q) => ({
      ...q,
      d: 0,
      mine: true,
      city: "Séoul",
      country: "Corée du Sud",
      hint: "",
      friend: "",
      link: "",
      tags: q.id.endsWith("c") ? [] : ["voyage"],
    }));
    const rows = [
      ["a", "2025-12-10", 0],
      ["a", "2026-01-03", 20],
      ["a", "2026-01-16", null],
      ["b", "2026-01-12", 12],
      ["c", "2026-01-08", null],
    ];
    const visits = rows.map(([q, day, rating], i) => ({
      id: "l3-v" + i,
      q: "me-l3-" + q,
      base: 10,
      ordinal: q === "a" ? i + 1 : 1,
      day,
      rating,
      time: 1000 + i,
      photos: i < 4 ? ["l3-photo" + i] : [],
      loc: "",
      note: "Récit fictif " + i,
    }));
    const data = ledger({
      ...current,
      quests: [...quests, ...current.quests],
      visits,
      events: [],
      counters: { "me-l3-a": 3, "me-l3-b": 1, "me-l3-c": 1 },
      bases: { "me-l3-a": 10, "me-l3-b": 10, "me-l3-c": 10 },
      hearts: ["me-l3-a"],
      tiers: [
        {
          id: "default-category-0",
          title: "Gastronomie",
          c: 0,
          items: [
            { q: "me-l3-a", rank: "A" },
            { q: "me-l3-c", rank: "B" },
          ],
        },
      ],
    });
    const blob = await resize(await (await fetch("./icon180.png")).blob());
    await persist(
      current,
      data,
      new Map(visits.flatMap((v) => v.photos.map((id) => [id, blob]))),
    );
  });
  await p.reload();
  await nav(p, "Souvenirs");
}
test("Journal mensuel, répétitions consultables et modes conservés sans écrire le voyage", async ({
  page: p,
}, info) => {
  await fixture(p);
  const before = await state(p);
  await expect(p.locator(".memory-section-title")).toHaveText([
    "janvier 2026",
    "décembre 2025",
  ]);
  await expect(p.locator(".memory")).toHaveCount(5);
  await p.locator(".memory-group.repeated > summary").click();
  await expect(
    p.locator(".memory-group.repeated .memory").first(),
  ).toBeVisible();
  await button(
    p,
    "Ouvrir l’expérience du 2026-01-03 · Souvenir fictif A",
  ).click();
  await expect(p.getByRole("dialog")).toContainText("Récit fictif 1");
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  await button(p, "Affichage compact").click();
  await nav(p, "Profil");
  await nav(p, "Souvenirs");
  await expect(button(p, "Affichage compact")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await state(p)).toEqual(before);
  await p.reload();
  await nav(p, "Souvenirs");
  await expect(button(p, "Affichage compact")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(p, "Filtrer les souvenirs").click();
  await p
    .getByLabel("Tag des souvenirs", { exact: true })
    .selectOption("voyage");
  await button(p, "Voir les résultats").click();
  await p.screenshot({
    path: info.outputPath("journal-mensuel.png"),
    animations: "disabled",
  });
});
test("Filtres partagés, ville de quête et Top par moyenne avec zéro valide", async ({
  page: p,
}, info) => {
  await fixture(p);
  await button(p, "Top").click();
  await expect(p.locator(".top-score")).toHaveText(["12/20", "10/20"]);
  await expect(p.locator(".top-cover img")).toHaveCount(2);
  await p.screenshot({
    path: info.outputPath("top-photos.png"),
    animations: "disabled",
  });
  await button(p, "Filtrer les souvenirs").click();
  await p.getByLabel("Ville du souvenir", { exact: true }).fill("seoul");
  await button(p, "Voir les résultats").click();
  await expect(p.locator(".top-card")).toHaveCount(2);
  await button(p, "Coups de cœur de toutes les catégories").click();
  await expect(p.locator(".top-score")).toHaveText(["10/20"]);
  await button(p, "Galerie").click();
  await expect(p.locator(".memory-gallery > div")).toHaveCount(3);
  await button(p, "Comparer").click();
  await expect(
    p.getByText("Réalise deux quêtes pour les comparer.", { exact: true }),
  ).toBeVisible();
});
test("Menu contextuel : annuler une suppression, corbeille réelle et récupération", async ({
  page: p,
}) => {
  await fixture(p);
  const before = await state(p);
  await p.locator(".memory-group.repeated > summary").click();
  const menu = button(p, "Actions du souvenir Souvenir fictif A · 2026-01-16");
  await menu.click();
  await button(p, "Supprimer").click();
  await expect(button(p, "Garder le souvenir")).toBeFocused();
  await button(p, "Garder le souvenir").click();
  await p.getByLabel("Fermer le panneau", { exact: true }).click();
  expect(await state(p)).toEqual(before);
  await expect(menu).toBeFocused();
  await menu.click();
  await button(p, "Supprimer").click();
  await button(p, "Mettre à la corbeille").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  let d = await state(p);
  expect(d.visits).toHaveLength(4);
  expect(d.trash[0].visit.id).toBe("l3-v2");
  await nav(p, "Réglages");
  await p.getByText("Corbeille · 1 souvenirs", { exact: true }).click();
  await button(p, "Restaurer le souvenir").click();
  d = await state(p);
  expect(d.visits).toHaveLength(5);
  expect(d.visits.find((v) => v.id === "l3-v2").photos).toEqual(["l3-photo2"]);
  expect(d.avatarChoices).toEqual(before.avatarChoices);
});
test("Classement filtré : édition sans perte des rangs masqués, poignée et focus après déplacement", async ({
  page: p,
}) => {
  await fixture(p);
  const before = await state(p);
  await button(p, "Coups de cœur de toutes les catégories").click();
  await button(p, "Tier lists").click();
  await expect(p.locator(".rank-name")).toHaveText(["Souvenir fictif A"]);
  expect(
    await p
      .locator(".rank-item")
      .first()
      .evaluate((el) => el.draggable),
  ).toBe(false);
  await expect(
    p.getByLabel("Déplacer Souvenir fictif A", { exact: true }),
  ).toHaveCSS("touch-action", "none");
  await button(p, "Classer Souvenir fictif A").click();
  await button(p, "Placer en S").click();
  await p.getByLabel("Fermer le choix du rang", { exact: true }).click();
  await expect(p.locator(".rank-name")).toBeFocused();
  const saved = await state(p);
  expect(saved.tiers[0].items.find((i) => i.q === "me-l3-c").rank).toBe("B");
  expect(saved.events).toEqual(before.events);
  await button(p, "Coups de cœur de toutes les catégories").click();
  await expect(p.locator('[data-rank="B"] .rank-name')).toHaveText([
    "Souvenir fictif C",
  ]);
});
test("Comparateur : moyennes, sélections distinctes et photos mises en valeur", async ({
  page: p,
}, info) => {
  await fixture(p);
  await button(p, "Comparer").click();
  await p.getByLabel("Deuxième quête", { exact: true }).selectOption("me-l3-b");
  await expect(p.locator(".compare-score")).toHaveText(["10/20", "12/20"]);
  await expect(p.locator(".compare-cover img").first()).toBeVisible();
  await expect(p.locator(".compare-cover img")).toHaveCount(2);
  expect(
    await p
      .getByLabel("Deuxième quête", { exact: true })
      .locator("option")
      .evaluateAll((els) => els.map((e) => e.value)),
  ).not.toContain("me-l3-a");
  await p.screenshot({
    path: info.outputPath("comparateur-photos.png"),
    animations: "disabled",
  });
  await p.setViewportSize({ width: 320, height: 568 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
