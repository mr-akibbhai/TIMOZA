import { expect, type ElectronApplication, type Page } from "@playwright/test";

// electron.launch() returns before the app has opened/navigated its first window.
// Await document readiness before starting the existing feature assertion clocks.
export async function waitForInitialDocument(app: ElectronApplication) {
  const page = await app.firstWindow();
  await page.waitForURL((url) => url.protocol === "file:");
  await page.waitForLoadState("domcontentloaded");
}

// Retained management features are deliberately reached through History in 1.3.
export async function openAdvancedTools(page: Page) {
  await page.waitForFunction(() => !!document.querySelector(".previous-tasks, .app-shell"));
  const more = page.getByRole("button", { name: "More tools", exact: true });
  if (await more.isVisible()) await more.click();
  await expect(page.locator(".app-shell")).toBeVisible();
}
