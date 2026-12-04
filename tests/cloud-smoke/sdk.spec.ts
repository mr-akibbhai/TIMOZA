import { test, expect, _electron as electron } from "@playwright/test";
import { waitForInitialDocument } from "../desktop/readiness";
test("configured cloud SDK initializes inside the sandbox and displays the actual Auth form", async () => {
  test.skip(
    !process.env.TIMOZA_CLOUD_SMOKE_APP,
    "Use the isolated test-cloud-smoke script",
  );
  const app = await electron.launch({
    args: [process.env.TIMOZA_CLOUD_SMOKE_APP!],
    env: {
      ...process.env,
      TIMOZA_TEST: "1",
      TIMOZA_TEST_DATA: process.env.TIMOZA_CLOUD_SMOKE_DATA!,
    },
  });
  try {
    await waitForInitialDocument(app);
    await expect
      .poll(() =>
        app
          .windows()
          .some(
            (window) =>
              window.url().startsWith("file:") &&
              !window.url().includes("#widget"),
          ),
      )
      .toBe(true);
    const dashboard = app
      .windows()
      .find(
        (window) =>
          window.url().startsWith("file:") && !window.url().includes("#widget"),
      )!;
    await expect(
      dashboard.getByRole("heading", {
        name: "Your notes",
      }),
    ).toBeVisible();
    await dashboard.getByRole("button", { name: "Settings", exact: true }).click();
    await dashboard.getByRole("button", { name: "Sign in or create account", exact: true }).click();
    await expect(
      dashboard.getByRole("textbox", { name: "Email address" }),
    ).toBeVisible();
    await expect(
      dashboard.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await expect(
      dashboard.getByText("Connect your TIMOZA cloud project"),
    ).toBeHidden();
  } finally {
    await app.close();
  }
});
