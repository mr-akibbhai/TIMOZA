import { expect, test, type Page, type Locator } from "@playwright/test";
async function add(page: Page, note: Locator, title: string, syllabus: string, deadline: string) {
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  if (await page.getByRole("button", { name: "Add to This Note", exact: true }).isDisabled()) {
    await page.getByRole("button", { name: "Create New Note", exact: true }).click();
    await page.getByRole("dialog", { name: "Create New Note", exact: true }).getByRole("button", { name: "Create Note", exact: true }).click();
    await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  }
  await page.getByRole("button", { name: "Add to This Note", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Make room for what matters", exact: true });
  await editor.getByLabel("Task title", { exact: true }).fill(title); await editor.getByLabel("Syllabus", { exact: true }).fill(syllabus);
  await editor.getByLabel("Deadline", { exact: true }).fill(deadline);
  await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
  await expect(note.getByRole("button", { name: `Task actions: ${title}`, exact: true })).toBeVisible();
}
test.beforeEach(async ({ page }) => { await page.goto("/"); await expect(page.locator(".paper-desk")).toBeVisible(); });
test("paper desk appends tasks, keeps each syllabus/countdown independent, and restores the same completed task", async ({ page }) => {
  const note = page.locator(".paper-note").first();
  await add(page, note, "Python", "Functions\nClasses", "2027-12-01T10:00");
  await add(page, note, "Assignment", "Introduction\nReferences", "2027-12-05T18:00");
  await expect(page.locator(".paper-desk-window")).toHaveCount(1); await expect(page.locator(".paper-task")).toHaveCount(2);
  await expect(page.locator(".app-shell")).toHaveCount(0);
  const first = page.locator(".paper-task").first(), second = page.locator(".paper-task").nth(1), id = await first.getAttribute("data-testid");
  expect(await first.locator(".paper-countdown").getAttribute("data-deadline")).not.toBe(await second.locator(".paper-countdown").getAttribute("data-deadline"));
  await first.getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect(second.locator("textarea")).toHaveCount(0);
  await page.getByLabel("Syllabus for Python", { exact: true }).fill("Functions revised\nClasses preserved");
  await first.locator(".paper-syllabus-toggle").click();
  await expect(page.getByLabel("Syllabus for Python", { exact: true })).toHaveCount(0);
  await second.getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect(page.getByLabel("Syllabus for Assignment", { exact: true })).toHaveValue("Introduction\nReferences");
  await first.getByRole("button", { name: "Task actions: Python", exact: true }).click(); await first.getByRole("menuitem", { name: "Done", exact: true }).click();
  await expect(page.locator(".paper-task")).toHaveCount(2); await expect(page.locator(".paper-task").last()).toHaveClass(/is-done/); await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  const history = page.getByRole("dialog", { name: "Previous Tasks", exact: true });
  await history.getByLabel("Previous task status").selectOption("completed");
  await expect(history.getByRole("button", { name: "Open task: Python", exact: true })).toContainText("Completed");
  await history.getByRole("button", { name: "Open task: Python", exact: true }).click(); await expect(history).toBeHidden();
  await expect(page.locator(".paper-task")).toHaveCount(2); await expect(page.getByTestId(id!)).toBeVisible();
  await page.getByTestId(id!).getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect(page.getByLabel("Syllabus for Python", { exact: true })).toHaveValue("Functions revised\nClasses preserved");
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await history.getByRole("button", { name: "Create New Note", exact: true }).click();
  await page.getByRole("dialog", { name: "Create New Note", exact: true }).getByRole("button", { name: "Create Note", exact: true }).click(); await expect(history).toBeHidden();
  await add(page, page.locator(".paper-note").nth(1), "Reading", "Chapter one", "2027-12-09T12:00");
  await expect(page.locator(".paper-desk-window")).toHaveCount(2); await expect(page.locator(".paper-note").first().locator(".paper-task")).toHaveCount(2);
  await page.reload(); await expect(page.locator(".paper-desk-window")).toHaveCount(2); await expect(page.locator(".paper-task")).toHaveCount(3);
});

for (const width of [375, 390, 430, 768, 1024, 1366, 1920]) test(`minimal paper notes remain readable at ${width}px without overlap or page overflow`, async ({ page }) => {
  await page.setViewportSize({ width, height: 960 });
  const note = page.locator(".paper-note").first();
  await add(page, note, "Task one", "An independent multiline syllabus.\n".repeat(30), "2027-12-01T12:00");
  await add(page, note, "Task two", "Syllabus two", "2027-12-02T12:00");
  await note.locator(".paper-task").first().getByRole("button", { name: "Syllabus", exact: false }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const firstBottom = await note.locator(".paper-task").first().evaluate((e) => e.getBoundingClientRect().bottom), secondTop = await note.locator(".paper-task").nth(1).evaluate((e) => e.getBoundingClientRect().top);
  expect(secondTop).toBeGreaterThanOrEqual(firstBottom);
  await expect(note.getByRole("button", { name: "Open Previous Tasks", exact: true })).toBeVisible();
  if ([390, 1366].includes(width)) await page.screenshot({ path: test.info().outputPath(`1.3-paper-${width}.png`), fullPage: true });
});
