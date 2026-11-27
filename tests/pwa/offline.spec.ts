import { test, expect } from "@playwright/test";
test("built PWA reloads and creates tasks without the network", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Make room for what matters.",
    }),
  ).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Make room for what matters.",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Task title").fill("Created entirely offline");
  await page.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(
    page.getByText("Created entirely offline").first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Created entirely offline").first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await context.setOffline(false);
});
