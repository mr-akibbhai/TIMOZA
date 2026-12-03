import { expect, test, type Page, type Locator } from "@playwright/test";
import { openAdvancedTools } from "./readiness";
async function create(page: Page, name = "") {
  await page.getByRole("button", { name: "Create New Note", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create New Note", exact: true });
  await expect(dialog.getByText("This will create a separate note for your tasks.")).toBeVisible();
  if (name) await dialog.getByLabel("Note Name (Optional)", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Create Note", exact: true }).click(); await expect(dialog).toBeHidden();
  return page.getByRole("region", { name: `Task note ${name || "Untitled Note"}`, exact: true });
}
async function add(page: Page, note: Locator, title: string, deadline: string) {
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await expect(page.getByText("Your new task will be added to this note.", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Add to This Note", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Make room for what matters", exact: true });
  await editor.getByLabel("Task title", { exact: true }).fill(title); await editor.getByLabel("Syllabus", { exact: true }).fill(`${title} syllabus`);
  await editor.getByLabel("Deadline", { exact: true }).fill(deadline); await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
}
test.beforeEach(async ({ page }) => { await page.goto("/"); await expect(page.locator(".paper-desk")).toBeVisible(); });
test("the older task-list Archive view also restores Done tasks as Active", async ({ page }) => {
  const note = await create(page, "Restoration"); await add(page, note, "Archived Done", "2027-12-10T12:00");
  await note.getByRole("button", { name: "Mark Archived Done Done", exact: true }).click();
  await note.getByRole("button", { name: "Archive Archived Done", exact: true }).click();
  await expect(page.locator(".paper-desk-window")).toHaveCount(0);
  await openAdvancedTools(page); await page.getByRole("textbox", { name: "Search workspace" }).fill("Archived Done");
  await page.getByRole("button", { name: "Archive off", exact: true }).click();
  await expect(page.locator(".task-row-completed")).toHaveCount(1);
  await page.getByLabel("Actions for Archived Done", { exact: true }).click(); await page.getByRole("button", { name: "Restore task", exact: true }).click();
  await expect(page.locator(".task-row")).toHaveCount(0); await page.getByRole("button", { name: "Archive on", exact: true }).click();
  await expect(page.getByRole("button", { name: "Complete Archived Done", exact: true })).toBeVisible(); await expect(page.locator(".task-row-completed")).toHaveCount(0);
});
test("unnamed/named notes stay separate and adding to the selected note never creates another", async ({ page }) => {
  await expect(page.getByText("TIMOZA 1.0", { exact: true })).toBeVisible();
  const unnamed = await create(page); await add(page, unnamed, "First", "2027-12-20T12:00");
  await expect(page.locator(".paper-desk-window")).toHaveCount(1);
  const second = await create(page, "Personal"); await add(page, second, "Second", "2027-12-10T12:00");
  await expect(unnamed.locator(".paper-task-title")).toHaveText("First"); await expect(second.locator(".paper-task-title")).toHaveText("Second");
  await unnamed.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await page.locator(".previous-note-tools > summary").click(); await page.getByLabel("Note title", { exact: true }).fill("Varsity"); await page.getByLabel("Note title", { exact: true }).press("Tab");
  await page.getByRole("button", { name: "Back to notes", exact: true }).click();
  await page.reload(); await expect(page.locator(".paper-desk-window")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Task note Varsity", exact: true }).locator(".paper-task-title")).toHaveText("First");
});
test("deadline edits, Done/reopen and archive/restore retain order, syllabus and identity offline", async ({ page, context }) => {
  const note = await create(page, "Study"); await context.setOffline(true);
  await add(page, note, "Later", "2027-12-20T12:00"); await add(page, note, "Earlier", "2027-12-10T12:00");
  const titles = note.locator(".paper-task-title"); await expect(titles).toHaveText(["Earlier", "Later"]);
  const firstId = await note.locator(".paper-task").first().getAttribute("data-testid");
  await note.getByRole("button", { name: "Mark Earlier Done", exact: true }).click(); await expect(titles).toHaveText(["Later", "Earlier"]);
  await expect(note.locator(".paper-task").last()).toHaveClass(/is-done/); await expect(note.locator(".paper-done-label")).toHaveText("Done");
  await expect(note.locator(".paper-task").last().locator(".paper-task-title")).toHaveCSS("text-decoration-line", "line-through");
  await note.getByRole("button", { name: "Mark Earlier Active", exact: true }).click(); await expect(titles).toHaveText(["Earlier", "Later"]);
  await note.getByRole("button", { name: "Task actions: Later", exact: true }).click(); await note.getByRole("menuitem", { name: "Change deadline", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Task details", exact: true });
  await editor.getByLabel("Deadline", { exact: true }).fill("2027-12-09T12:00"); await editor.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(titles).toHaveText(["Later", "Earlier"]);
  await note.getByRole("button", { name: "Archive Earlier", exact: true }).click(); await expect(titles).toHaveText(["Later"]);
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await page.getByLabel("Previous task status").selectOption("archived"); await page.getByRole("button", { name: "Open task: Earlier", exact: true }).click();
  await expect(titles).toHaveText(["Later", "Earlier"]); await expect(page.getByTestId(firstId!)).toBeVisible();
  await note.getByRole("button", { name: "Mark Later Done", exact: true }).click();
  // The Done control updates after the IndexedDB write completes.
  await expect(note.getByRole("button", { name: "Mark Later Active", exact: true })).toBeVisible();
  // Offline edits are above; the dev server has no offline navigation cache.
  // Production PWA offline reload is covered by the dedicated PWA suite.
  await context.setOffline(false); await page.reload(); await expect(titles).toHaveText(["Earlier", "Later"]); await expect(note.locator(".paper-task").last()).toHaveClass(/is-done/);
});

test("Web clock/wake catch-up persists expiry and an explicit reopen stays Active", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-12-01T11:50:00Z") }); await page.reload();
  const note = await create(page, "Clock test"); await add(page, note, "Timed task", "2027-12-01T18:00");
  await expect(note.getByRole("button", { name: "Mark Timed task Done", exact: true })).toBeVisible();
  const id = await note.locator(".paper-task").getAttribute("data-testid");
  await page.clock.fastForward(11 * 60 * 1000);
  await expect(note.getByRole("button", { name: "Mark Timed task Active", exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByTestId(id!)).toHaveClass(/is-done/);
  await note.getByRole("button", { name: "Mark Timed task Active", exact: true }).click();
  await page.clock.fastForward(60 * 1000); await page.reload();
  await expect(note.getByRole("button", { name: "Mark Timed task Done", exact: true })).toBeVisible();
  await expect(note.locator(".paper-done-label")).toHaveCount(0); await expect(note.locator(".paper-task")).toHaveCount(1);
});
