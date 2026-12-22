import { test, expect } from "@playwright/test";
test("Favori dans la file principale : remonte en tête et persiste", async ({
  page: p,
}) => {
  await p.goto("http://127.0.0.1:4175/");
  await p
    .locator("nav")
    .getByRole("button", { name: "Quêtes", exact: true })
    .click();
  await expect(
    p.getByRole("button", { name: "Mes envies", exact: true }),
  ).toHaveCount(0);
  const rows = p.locator(".quest-row"),
    count = await rows.count();
  const name = await rows.last().locator(".entry b").innerText();
  await rows.last().locator(".quest-bookmark").click();
  await expect(rows.first().locator(".entry b")).toHaveText(name);
  await expect(rows).toHaveCount(count);
  await p.reload();
  await p
    .locator("nav")
    .getByRole("button", { name: "Quêtes", exact: true })
    .click();
  await expect(rows.first().locator(".entry b")).toHaveText(name);
  await expect(rows.first().locator(".quest-bookmark")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
