import { test, expect } from "@playwright/test";
test("an existing service-worker notification message can leave the minimal view", async ({ page }) => {
  await page.goto("/"); await expect(page.locator(".paper-desk")).toBeVisible();
  // Simulated foreground message, not a physical OS notification/permission test.
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "open-notifications" } })));
  await expect(page.getByRole("heading", { name: "Keep the important things close.", exact: true })).toBeVisible();
});
test("built paper-note PWA reloads and creates tasks without the network", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".paper-desk")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".paper-desk")).toBeVisible();
  await page.getByRole("button", { name: "Create New Note", exact: true }).click();
  const creation = page.getByRole("dialog", { name: "Create New Note", exact: true });
  await creation.getByRole("button", { name: "Create Note", exact: true }).click();
  await expect(creation).toBeHidden();
  for (const title of ["Offline first", "Offline second"]) {
    await page.getByRole("button", { name: "Open Previous Tasks", exact: true }).first().click();
    await page.getByRole("button", { name: "Add to This Note", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Make room for what matters", exact: true });
    await editor.getByLabel("Task title", { exact: true }).fill(title);
    await editor.getByLabel("Syllabus", { exact: true }).fill(`${title}\nSecond line`);
    await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
  }
  await expect(page.locator(".paper-desk-window")).toHaveCount(1);
  const identities = await page.locator(".paper-task").evaluateAll((items) => items.map((e) => e.getAttribute("data-testid")));
  await page.locator(".paper-task").first().getByRole("button", { name: "Syllabus", exact: false }).click();
  await page.getByLabel("Syllabus for Offline first", { exact: true }).fill("Edited while offline\nStill here");
  await page.getByLabel("Syllabus for Offline first", { exact: true }).press("Tab");
  await expect(page.getByRole("button", { name: "Save syllabus", exact: true })).toBeDisabled();
  await expect(page.getByLabel("Syllabus for Offline first", { exact: true })).toBeEnabled();
  await page.reload(); await expect(page.locator(".paper-task")).toHaveCount(2);
  expect(await page.locator(".paper-task").evaluateAll((items) => items.map((e) => e.getAttribute("data-testid")))).toEqual(identities);
  await page.locator(".paper-task").first().getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect(page.getByLabel("Syllabus for Offline first", { exact: true })).toHaveValue("Edited while offline\nStill here");
  await page.locator(".paper-task").nth(1).getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect(page.getByLabel("Syllabus for Offline second", { exact: true })).toHaveValue("Offline second\nSecond line");
  expect(errors).toEqual([]);
  await context.setOffline(false);
});
