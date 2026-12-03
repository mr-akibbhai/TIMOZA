import { test, expect, type Page } from "@playwright/test";
async function createTask(
  page: Page,
  title = "Write the research proposal",
  extra?: () => Promise<void>,
) {
  await page
    .getByRole("button", { name: "New task", exact: true })
    .first()
    .click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Task title").fill(title);
  await modal.getByLabel("Deadline", { exact: true }).fill("2026-12-25T18:00");
  if (extra) await extra();
  await modal.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(modal).toBeHidden();
}
test.beforeEach(async ({ page }) => {
  await page.goto("/#dashboard");
  await expect(
    page.getByRole("heading", {
      name: "A little focus. A lot of possibility.",
    }),
  ).toBeVisible();
});
test("create, edit, complete, reopen and permanent history", async ({
  page,
}) => {
  await createTask(page);
  await expect(
    page.getByText("Write the research proposal").first(),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "My tasks" })
    .click();
  await page
    .getByRole("button", {
      name: "Edit Write the research proposal",
      exact: true,
    })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Task title")
    .fill("Submit the research proposal");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Complete Submit the research proposal",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "completed", exact: true }).click();
  await expect(
    page.getByText("Submit the research proposal", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Reopen Submit the research proposal",
      exact: true,
    })
    .click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "History", exact: true })
    .click();
  await expect(page.getByText("Task reopened", { exact: true })).toBeVisible();
  await page
    .getByRole("combobox", { name: "Filter activity" })
    .selectOption("completed");
  await expect(page.getByText("Task completed", { exact: true })).toBeVisible();
  await expect(page.getByText("Task reopened", { exact: true })).toBeHidden();
});
test("persists tasks through browser reload and offline edits", async ({
  page,
  context,
}) => {
  await createTask(page, "Work offline");
  await page.reload();
  await expect(page.getByText("Work offline").first()).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Edit Work offline", exact: true })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Task title")
    .fill("Saved without the internet");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Saved without the internet").first(),
  ).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(
    page.getByText("Saved without the internet").first(),
  ).toBeVisible();
});
test("calendar navigation and four views", async ({ page }) => {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Calendar", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your time, beautifully mapped." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next calendar period" }).click();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  for (const view of ["week", "day", "agenda", "month"]) {
    await page.getByRole("button", { name: view, exact: true }).click();
    await expect(page.locator(".calendar-panel")).toBeVisible();
  }
});
test("light, dark and persisted appearance", async ({ page }) => {
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
test("recurring tasks and live countdown", async ({ page }) => {
  await createTask(page, "Daily reading", async () => {
    await page.getByLabel("Repeat this task").check();
    await page
      .getByRole("combobox", { name: "Schedule", exact: true })
      .selectOption("daily");
    await page.getByLabel("End date (optional)").fill("2026-12-28");
  });
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "My tasks" })
    .click();
  await expect(page.locator(".task-row")).toHaveCount(4);
  const first = page.locator(".countdown").first();
  const before = await first.innerText();
  await expect.poll(async () => first.innerText()).not.toBe(before);
});
test("edits an entire recurring schedule while retaining removed occurrences", async ({
  page,
}) => {
  await createTask(page, "Regular review", async () => {
    await page.getByLabel("Repeat this task").check();
    await page
      .getByRole("combobox", { name: "Schedule", exact: true })
      .selectOption("daily");
    await page.getByLabel("End date (optional)").fill("2026-12-28");
  });
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "My tasks" })
    .click();
  await page
    .getByRole("button", { name: "Edit Regular review", exact: true })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Apply changes to" })
    .selectOption("series");
  await page
    .getByRole("combobox", { name: "Schedule", exact: true })
    .selectOption("custom");
  await page.getByRole("spinbutton", { name: "Every days" }).fill("2");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator(".status-cancelled")).toHaveCount(2);
  await expect(page.locator(".status-upcoming")).toHaveCount(2);
});
test("manual backup export and validated restore preview", async ({ page }) => {
  await createTask(page, "Back me up");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export backup", exact: true })
    .click();
  const download = await downloadEvent;
  const path = await download.path();
  expect(path).toBeTruthy();
  await page.locator("input[type=file]").setInputFiles(path!);
  await expect(
    page.getByRole("heading", { name: "Restore this backup?" }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(page.getByText("Backup merged successfully")).toBeVisible();
});
test("widget live preview and quick creation", async ({ page }) => {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Sticky widget", exact: true })
    .click();
  await expect(page.locator(".mini-widget")).toBeVisible();
  await page.getByRole("button", { name: "Quick add", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Task title")
    .fill("A task from Mini");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(
    page.locator(".mini-widget").getByText("A task from Mini"),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: "Expanded by default" }).check();
  await expect(page.locator(".mini-widget")).toHaveClass(/expanded/);
  await page
    .getByRole("textbox", { name: "Widget quick note" })
    .fill("An idea from the floating workspace");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(
    page
      .locator(".widget-note")
      .getByText("An idea from the floating workspace"),
  ).toBeVisible();
});
test("search, priorities, categories and cancelled tasks", async ({ page }) => {
  await createTask(page, "Research notes");
  await page
    .getByRole("textbox", { name: "Search workspace" })
    .fill("Research");
  await expect(
    page.getByRole("heading", { name: "Your tasks, in focus." }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Filter priority" })
    .selectOption("low");
  await expect(page.getByText("Nothing in this view yet")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Filter priority" })
    .selectOption("all");
  await expect(page.locator(".task-row")).toHaveCount(1);
});
test("auth reports missing cloud configuration honestly", async ({ page }) => {
  await page.getByRole("button", { name: /Your personal space/ }).click();
  await expect(
    page.getByRole("heading", { name: "Connect your TIMOZA cloud project" }),
  ).toBeVisible();
});
test("dashboard and mobile layouts have no horizontal overflow", async ({
  page,
}) => {
  await page.screenshot({
    path: test.info().outputPath("dashboard-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("dashboard-mobile.png"),
    fullPage: true,
  });
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "My tasks" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your tasks, in focus." }),
  ).toBeVisible();
});
test("all navigation pages render without uncaught errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const name of [
    "My tasks",
    "Calendar",
    "Countdown",
    "Sticky widget",
    "History",
    "Analytics",
    "Notifications",
    "Sync manager",
    "Settings",
    "Overview",
  ]) {
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name, exact: true })
      .click();
    await expect(page.locator("main h1")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
