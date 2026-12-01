import { expect, type Page } from "@playwright/test";
// Compatibility checks enter retained advanced tools through the real menu.
export async function openAdvancedTools(page: Page) {
  await expect(page.locator(".paper-desk,.app-shell")).toBeVisible();
  if (await page.locator(".paper-desk").isVisible()) {
    await page.getByRole("button", { name: "Open Previous Tasks", exact: true }).first().click();
    await page.getByRole("button", { name: "More tools", exact: true }).click();
  }
  await expect(page.locator(".app-shell")).toBeVisible();
}
