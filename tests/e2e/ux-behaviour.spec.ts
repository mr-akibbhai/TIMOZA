import { expect, test, type Page, type Locator } from "@playwright/test";

async function note(page: Page, name: string) {
  await page.getByRole("button", { name: "Create New Note", exact: true }).click();
  const unnamed = page.getByRole("region", { name: "Task note Untitled Note" });
  await expect(unnamed).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await unnamed.getByRole("button", { name: "Note options" }).click();
  await page.getByLabel("Note name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save note" }).click();
  const result = page.getByRole("region", { name: "Task note " + name });
  await expect(result).toBeVisible();
  return result;
}

async function add(page: Page, note: Locator, title: string, deadline: string, topics: string[] = []) {
  await note.getByRole("button", { name: "Add Task", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Create New Task" });
  await form.getByLabel("Task title").fill(title);
  await form.getByLabel("Short description").fill("A short description");
  await form.getByLabel(/^Deadline/).fill(deadline);
  for (const label of ["Priority", "Category", "Labels"]) await expect(form.getByLabel(label, { exact: true })).toHaveCount(0);
  if (topics.length) {
    await form.getByLabel("Syllabus mode").selectOption("topics");
    for (const [index, topic] of topics.entries()) {
      await form.getByRole("button", { name: "Add topic" }).click();
      await form.getByLabel("Topic " + (index + 1), { exact: true }).fill(topic);
    }
  } else if (title !== "No syllabus") {
    await form.getByLabel("Syllabus (optional)", { exact: true }).fill("Introduction\nExercises");
  }
  await form.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(form).toBeHidden();
  return note.locator(".paper-task").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
});

test("creates and renames separate notes in one click and persists a readable custom color", async ({ page }) => {
  const study = await note(page, "Study");
  await study.getByRole("button", { name: "Note options" }).click();
  await page.getByLabel("Custom color").fill("#25052a");
  await page.getByRole("button", { name: "Save note" }).click();
  const task = await add(page, study, "Text task", "2027-12-20T12:00");
  await expect(task.locator(".paper-syllabus-text")).toHaveText("Introduction\nExercises");
  await expect(task.getByRole("button", { name: /Syllabus/i })).toHaveCount(0);
  const personal = await note(page, "Personal");
  const empty = await add(page, personal, "No syllabus", "2027-12-20T12:00");
  await expect(empty.locator(".paper-syllabus-text, .paper-topics")).toHaveCount(0);
  await page.reload();
  await expect(study).toHaveCSS("background-color", "rgb(37, 5, 42)");
  await expect(study).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(study.getByRole("heading", { name: "Text task" })).toBeVisible();
  await expect(personal.getByRole("heading", { name: "No syllabus" })).toBeVisible();
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: test.info().outputPath("notes-" + width + ".png") });
  }
});

test("preserves topic progress independently of the task and edits individual topics", async ({ page, context }) => {
  const study = await note(page, "Python");
  await context.setOffline(true);
  const task = await add(page, study, "Learn Python", "2027-12-20T12:00", ["Loops", "Functions"]);
  for (const name of ["Loops", "Functions"]) {
    const box = task.getByRole("checkbox", { name, exact: true });
    await box.click();
    await expect(box).toBeChecked();
  }
  await expect(task).toHaveAttribute("data-task-state", /^(?!completed$).+/);
  await task.getByRole("button", { name: "Edit Learn Python" }).click();
  const form = page.getByRole("dialog", { name: "Edit Task" });
  await form.getByLabel("Topic 1", { exact: true }).fill("Loops and iteration");
  await form.getByRole("button", { name: "Remove topic 2" }).click();
  await form.getByRole("button", { name: "Add topic" }).click();
  await form.getByLabel("Topic 2", { exact: true }).fill("Classes");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form).toBeHidden();
  await expect(task.getByRole("checkbox", { name: "Loops and iteration" })).toBeChecked();
  await expect(task.getByRole("checkbox", { name: "Classes" })).not.toBeChecked();
  await context.setOffline(false);
  await page.reload();
  await expect(task.getByRole("checkbox", { name: "Loops and iteration" })).toBeChecked();
  await expect(task.getByRole("checkbox", { name: "Completed: Learn Python" })).not.toBeChecked();
});

test("keeps deadline order, status views, archive restoration and task identity", async ({ page }) => {
  const study = await note(page, "Deadlines");
  const later = await add(page, study, "Later", "2027-12-20T12:00");
  const earlier = await add(page, study, "Earlier", "2027-12-10T12:00");
  const id = await earlier.getAttribute("data-testid");
  const titles = study.locator(".paper-task-title");
  await expect(titles).toHaveText(["Earlier", "Later"]);
  await later.getByRole("button", { name: "Change deadline for Later" }).click();
  const dialog = page.getByRole("dialog", { name: "Change deadline" });
  await dialog.getByLabel(/^Deadline/).fill("2027-12-09T12:00");
  await dialog.getByRole("button", { name: "Save deadline" }).click();
  await expect(titles).toHaveText(["Later", "Earlier"]);
  await later.getByRole("checkbox", { name: "Completed: Later" }).check();
  await expect(titles).toHaveText(["Earlier", "Later"]);
  await expect(later.locator("h3")).toHaveCSS("text-decoration-line", "line-through");
  await earlier.getByRole("button", { name: "Archive Earlier" }).click();
  await expect(titles).toHaveText(["Later"]);
  await study.getByRole("button", { name: "Open My Tasks" }).click();
  await expect(page.getByRole("heading", { name: "My Tasks" })).toBeVisible();
  const views = page.getByRole("group", { name: "Task views" });
  await expect(views.getByRole("button")).toHaveText(["All Tasks", "Upcoming", "Completed", "Cancelled"]);
  await views.getByRole("button", { name: "Completed" }).click();
  await expect(page.locator(".my-tasks > .my-tasks-grid .paper-task-title")).toHaveText(["Later"]);
  await page.getByText("Archived tasks (1)", { exact: true }).click();
  await page.getByTestId(id!).getByRole("button", { name: "Restore", exact: true }).click();
  await views.getByRole("button", { name: "Upcoming" }).click();
  await expect(page.getByTestId(id!)).toBeVisible();
  await page.getByTestId(id!).getByRole("button", { name: "Edit Earlier" }).click();
  await page.getByText("Task actions and activity").click();
  await page.getByRole("button", { name: "Cancel task", exact: true }).click();
  await views.getByRole("button", { name: "Cancelled" }).click();
  await expect(page.getByTestId(id!)).toBeVisible();
  await page.getByTestId(id!).getByRole("button", { name: "Mark Earlier Active" }).click();
  await expect(page.getByTestId(id!)).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Notes" }).click();
  await expect(study.getByTestId(id!)).toBeVisible();
});

test("keeps Overview and Settings while removing legacy navigation", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("button")).toHaveText(["Notes", "My Tasks", "Overview"]);
  await nav.getByRole("button", { name: "Overview" }).click();
  await expect(page.locator(".dashboard,.page-heading").first()).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText("Your categories")).toHaveCount(0);
  for (const route of ["widget", "analytics"]) {
    await page.goto("/#" + route);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
  }
});

test("Web clock catch-up persists expiry and an explicit reopen stays Active", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-12-01T11:50:00Z") });
  await page.reload();
  const study = await note(page, "Clock");
  const task = await add(page, study, "Timed task", "2027-12-01T18:00");
  await page.clock.fastForward(11 * 60 * 1000);
  await expect(task.getByRole("checkbox", { name: "Completed: Timed task" })).toBeChecked();
  await page.reload();
  await expect(task).toHaveClass(/is-done/);
  await task.getByRole("checkbox", { name: "Completed: Timed task" }).uncheck();
  await expect(task.getByRole("checkbox", { name: "Completed: Timed task" })).not.toBeChecked();
  await page.clock.fastForward(60 * 1000);
  await page.reload();
  await expect(task.getByRole("checkbox", { name: "Completed: Timed task" })).not.toBeChecked();
});
