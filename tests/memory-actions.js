export async function memoryAction(page, action, questName) {
  const group = questName
    ? page.locator(".memory-group").filter({ hasText: questName }).first()
    : page.locator(".memory-group").first();
  if (await group.evaluate((el) => el.tagName === "DETAILS" && !el.open))
    await group.locator("summary").click();
  await group
    .locator(".memory")
    .first()
    .getByRole("button", { name: /^Actions du souvenir / })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: action, exact: true })
    .click();
  if (action === "Supprimer")
    await page
      .getByRole("button", { name: "Mettre à la corbeille", exact: true })
      .click();
}
