import { test, expect } from "@playwright/test";
test("an existing service-worker notification message can leave the minimal view", async ({ page }) => {
  await page.goto("/"); await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
  await page.getByRole("button", { name: "Create New Note", exact: true }).click();
  await expect(page.getByRole("region", { name: "Task note Untitled Note" })).toBeVisible();
  for (const title of ["Offline first", "Offline second"]) {
    await page.getByRole("button", { name: "Add Task", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Create New Task", exact: true });
    await editor.getByLabel("Task title", { exact: true }).fill(title);
    await editor.getByLabel("Syllabus (optional)", { exact: true }).fill(`${title}\nSecond line`);
    await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
  }
  await expect(page.getByRole("region", { name: "Task note Untitled Note" })).toHaveCount(1);
  const identities = await page.locator(".paper-task").evaluateAll((items) => items.map((e) => e.getAttribute("data-testid")));
  await page.getByRole("button", { name: "Edit Offline first" }).click();
  const editor = page.getByRole("dialog", { name: "Edit Task" });
  await editor.getByLabel("Syllabus (optional)", { exact: true }).fill("Edited while offline\nStill here");
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).toBeHidden();
  await page.reload(); await expect(page.locator(".paper-task")).toHaveCount(2);
  expect(await page.locator(".paper-task").evaluateAll((items) => items.map((e) => e.getAttribute("data-testid")))).toEqual(identities);
  await expect(page.locator(".paper-task .paper-syllabus-text")).toHaveText(["Edited while offline\nStill here", "Offline second\nSecond line"]);
  expect(errors).toEqual([]);
  await context.setOffline(false);
});
