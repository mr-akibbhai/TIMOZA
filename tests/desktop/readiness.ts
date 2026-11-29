import type { ElectronApplication } from "@playwright/test";

// electron.launch() returns before the app has opened/navigated its first window.
// Await document readiness before starting the existing feature assertion clocks.
export async function waitForInitialDocument(app: ElectronApplication) {
  const page = await app.firstWindow();
  await page.waitForURL((url) => url.protocol === "file:");
  await page.waitForLoadState("domcontentloaded");
}
