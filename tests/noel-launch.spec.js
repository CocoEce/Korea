import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });
const origin = "http://127.0.0.1:4175/";
const nav = (p, name) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();

test("Accueil Noël Mignouf : vidéo teaser visible, barre XP verrouillée, quêtes bloquées puis débloquées au démarrage du voyage", async ({
  page: p,
}) => {
  p.on("dialog", (d) => d.accept());
  await p.goto(origin);

  // 1. Vidéo teaser visible sur l'écran d'accueil
  await expect(
    p.getByRole("heading", { name: "Joyeux Noël Mignouf !", exact: true }),
  ).toBeVisible();
  const video = p.locator("video.teaser-video");
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute("src", /^\.\/teaser-mignouf\.mp4/);

  // 2. Barre d'XP verrouillée
  await expect(p.getByText("Progression verrouillée")).toBeVisible();

  // 3. Quêtes consultables mais réalisation bloquée avant le départ
  await nav(p, "Quêtes");
  await expect(
    p.getByText(/Quêtes verrouillées avant le départ/),
  ).toBeVisible();
  await expect(p.locator(".quest-row .tick").first()).toBeDisabled();

  // 4. Retour sur l'accueil et clic sur « Le voyage a commencé ! »
  await nav(p, "Profil");
  await p
    .getByRole("button", { name: "Le voyage a commencé !", exact: true })
    .click();

  // 5. Barre d'XP et quêtes immédiatement débloquées, vidéo toujours rejouable
  await expect(p.getByText("Progression verrouillée")).toHaveCount(0);
  await expect(p.getByText(/Niveau 1/)).toBeVisible();
  await expect(
    p.getByRole("button", {
      name: "Revoir la vidéo de présentation",
      exact: true,
    }),
  ).toBeVisible();

  await nav(p, "Quêtes");
  await expect(p.locator(".quest-row .tick").first()).toBeEnabled();

  // 6. Persistance après rechargement
  await p.reload();
  await expect(p.getByText("Progression verrouillée")).toHaveCount(0);
  await expect(p.getByText(/Niveau 1/)).toBeVisible();
});
