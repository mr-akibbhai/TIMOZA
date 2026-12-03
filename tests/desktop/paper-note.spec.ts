import { _electron as electron, test, expect, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";
let app: ElectronApplication, history: Page, profile: string;
const notes = () => app.windows().filter((p) => p.url().includes("#workspace="));
async function launch() {
  app = await electron.launch({
    ...(process.env.TIMOZA_PACKAGED === "1" ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE!), args: [] } : { args: [resolve("apps/desktop")] }),
    env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: profile },
  });
  await waitForInitialDocument(app);
  history = app.windows().find((p) => p.url().startsWith("file:") && !p.url().includes("#"))!;
  await expect(history.getByRole("heading", { name: "Previous Tasks", exact: true })).toBeVisible();
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(profile);
}
const snapshot = () => history.evaluate(async () => window.timoza!.read((await window.timoza!.currentAccount())!));
async function newNote(name: string) {
  const existing = new Set(notes().map((p) => p.url()));
  await history.getByRole("button", { name: "Create New Note", exact: true }).click();
  const dialog = history.getByRole("dialog", { name: "Create New Note", exact: true });
  await dialog.getByRole("button", { name: "Create Note", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => notes().filter((p) => !existing.has(p.url())).length).toBe(1);
  const page = notes().find((p) => !existing.has(p.url()))!;
  const id = page.url().split("#workspace=")[1];
  await page.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  if (!await history.getByLabel("Note title", { exact: true }).isVisible())
    await history.getByText("Note options: Untitled Note", { exact: true }).click();
  await history.getByLabel("Note title", { exact: true }).fill(name);
  await history.getByLabel("Note title", { exact: true }).press("Tab");
  await expect.poll(async () => (await snapshot()).data.workspaces.find((w) => w.id === id)?.name).toBe(name);
  return { page, id };
}
async function add(note: Page, title: string, syllabus = "Read chapter one\nSolve the exercises", deadline = "2027-12-01T18:00") {
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await history.getByRole("button", { name: "Add to This Note", exact: true }).click();
  const form = history.getByRole("dialog", { name: "Make room for what matters", exact: true });
  await form.getByLabel("Task title", { exact: true }).fill(title);
  await form.getByLabel("Syllabus", { exact: true }).fill(syllabus);
  await form.getByLabel("Deadline", { exact: false }).fill(deadline);
  await form.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(form).toBeHidden();
  await expect(note.getByRole("button", { name: `Task actions: ${title}`, exact: true })).toBeVisible();
}
test.beforeEach(async () => { profile = await mkdtemp(join(tmpdir(), "timoza-paper-")); await launch(); });
test.afterEach(async () => { await app?.close(); });

test("one paper note appends independent tasks, inline syllabuses and countdowns without another native window", async () => {
  const { page } = await newNote("Study");
  await add(page, "Task 1"); await add(page, "Task 2", "Another syllabus", "2028-02-01T18:00");
  expect(notes()).toHaveLength(1);
  const before = await snapshot(); expect(new Set(before.data.tasks.map((t) => t.id)).size).toBe(2);
  const [first, second] = before.data.tasks, one = page.getByTestId(`paper-task-${first.id}`), two = page.getByTestId(`paper-task-${second.id}`);
  const height = await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds().height, page.url().split("#workspace=")[1]);
  await one.getByRole("button", { name: "Syllabus", exact: false }).click();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds().height, page.url().split("#workspace=")[1])).toBeGreaterThan(height);
  await expect(two.getByRole("textbox")).toHaveCount(0);
  await one.getByRole("textbox").fill("Edited syllabus\nOnly for task one"); await one.getByRole("textbox").press("Tab");
  await expect.poll(async () => (await snapshot()).data.tasks[0].description).toBe("Edited syllabus\nOnly for task one");
  expect((await snapshot()).data.tasks[1]).toEqual(second);
  const order = await page.locator(".paper-task").evaluateAll((nodes) => nodes.map((n) => ({ top: n.getBoundingClientRect().top, bottom: n.getBoundingClientRect().bottom })));
  expect(order[1].top).toBeGreaterThanOrEqual(order[0].bottom);
  expect(await one.getByLabel("Countdown for Task 1").innerText()).not.toBe(await two.getByLabel("Countdown for Task 2").innerText());
  await expect(page.locator(".paper-note > .paper-drag-strip button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Minimize TIMOZA window", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide TIMOZA window", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /dashboard|inbox|expand/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Mark .+ Done$/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Archive Task [12]$/ })).toHaveCount(2);
  await page.screenshot({ path: test.info().outputPath("1.3-native-paper.png") });
});

test("Done affects one task; History restores the original task/note and prevents duplicate entries/windows", async () => {
  const { page, id } = await newNote("Work"); await add(page, "First"); await add(page, "Second");
  const before = await snapshot(), first = before.data.tasks[0];
  await page.getByRole("button", { name: "Task actions: First", exact: true }).click();
  await page.getByRole("menuitem", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: "Task actions: First", exact: true })).toBeVisible();
  await expect(page.locator(".paper-task").last()).toHaveClass(/is-done/);
  await expect(page.getByRole("button", { name: "Task actions: Second", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Open Previous Tasks" }).click();
  await history.getByRole("button", { name: "Open task: First", exact: true }).click();
  await expect(page.getByRole("button", { name: "Task actions: First", exact: true })).toBeVisible();
  const restored = await snapshot(); expect(restored.data.tasks[0]).toMatchObject({ id: first.id, description: first.description, deadline: first.deadline, status: "open" });
  expect(restored.data.task_cards.find((c) => c.taskId === first.id)?.workspaceId).toBe(id);
  const completion = restored.data.task_events.find((e) => e.taskId === first.id && e.kind === "completed")!;
  for (let i = 0; i < 2; i++) { await page.getByRole("button", { name: "Open Previous Tasks" }).click(); await history.getByRole("button", { name: "Open task: First", exact: true }).click(); }
  const final = await snapshot(); expect(notes()).toHaveLength(1); expect(final.data.tasks).toHaveLength(2);
  expect(final.operations).toEqual(restored.operations); expect(final.data.task_events.find((e) => e.id === completion.id)).toEqual(completion);
});

test("a stale inline syllabus keeps its draft and requires review before replacing newer saved text", async () => {
  const { page } = await newNote("Draft review"); await add(page, "Shared task", "Original saved syllabus");
  const task = (await snapshot()).data.tasks[0], field = page.getByLabel("Syllabus for Shared task", { exact: true });
  await page.locator(".paper-syllabus-toggle").click(); await field.fill("Unsaved local draft\nPreserved on conflict");
  await history.evaluate(async (id) => {
    const uid = (await window.timoza!.currentAccount())!, s = await window.timoza!.read(uid), t = s.data.tasks.find((t) => t.id === id)!;
    await window.timoza!.execute(uid, { type: "syllabus", id, text: "Newer saved syllabus", expectedVersion: t.version });
  }, task.id);
  await field.press("Tab");
  await expect(page.getByRole("alert")).toContainText("changed elsewhere");
  await expect(field).toHaveValue("Unsaved local draft\nPreserved on conflict");
  expect((await snapshot()).data.tasks[0].description).toBe("Newer saved syllabus");
  await expect(page.getByRole("alert")).toContainText("Newer saved syllabus");
  await page.getByRole("button", { name: "Keep my draft for review", exact: true }).click();
  await page.getByRole("button", { name: "Save syllabus", exact: true }).click();
  await expect.poll(async () => (await snapshot()).data.tasks[0].description).toBe("Unsaved local draft\nPreserved on conflict");
  expect((await snapshot()).data.tasks[0].id).toBe(task.id);
});

test("all-Done notes remain visible; archived history restores the original note and its saved data", async () => {
  const { page, id } = await newNote("Archive"); await add(page, "Keep the identity");
  const before = await snapshot(), task = before.data.tasks[0];
  await page.getByRole("button", { name: "Task actions: Keep the identity" }).click();
  await page.getByRole("menuitem", { name: "Done", exact: true }).click();
  await expect.poll(() => notes().length).toBe(1);
  await expect(page.locator(".paper-task.is-done")).toHaveCount(1);
  await history.evaluate(async (id) => { const uid = (await window.timoza!.currentAccount())!; await window.timoza!.execute(uid, { type: "archiveWorkspace", id, destinationId: null }); await window.timoza!.history(uid); }, id);
  await history.getByRole("button", { name: "Open task: Keep the identity", exact: true }).click();
  await expect.poll(() => notes().length).toBe(1);
  expect(notes()[0].url()).toContain(id);
  expect((await snapshot()).data.tasks[0]).toMatchObject({ id: task.id, title: task.title, description: task.description, deadline: task.deadline, status: "open" });
});

test("multiple notes, saved syllabuses, manually sized/pinned windows and account isolation survive restart", async () => {
  const a = await newNote("A"); await add(a.page, "A task", "A syllabus");
  await a.page.getByRole("button", { name: "Open Previous Tasks" }).click();
  const b = await newNote("B"); await add(b.page, "B task", "B syllabus");
  const before = await snapshot(); const uid = before.userId;
  const geometry = await app.evaluate(({ BrowserWindow }, id) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!; w.emit("will-resize", { preventDefault() {} }, w.getBounds(), {}); w.setBounds({ x: 100, y: 80, width: 460, height: 500 }); return w.getBounds(); }, a.id);
  await history.evaluate(async ({ uid, id }) => window.timoza!.workspacePreferences(uid, id, { alwaysOnTop: false }), { uid, id: a.id });
  expect(await a.page.evaluate(async ({ uid, id }) => { try { await window.timoza!.history(uid, id); return false; } catch { return true; } }, { uid, id: b.id })).toBe(true);
  expect(await a.page.evaluate(async ({ uid, id }) => { try { await window.timoza!.execute(uid, { type: "syllabus", id, text: "forged", expectedVersion: 1 }); return false; } catch { return true; } }, { uid, id: before.data.tasks[1].id })).toBe(true);
  await app.close(); await launch();
  await expect.poll(() => notes().length).toBe(2);
  const after = await snapshot(); expect(after.data.tasks).toEqual(before.data.tasks); expect(after.operations).toEqual(before.operations);
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds(), a.id)).toEqual(geometry);
  expect(await history.evaluate(async ({ uid, id }) => (await window.timoza!.workspacePreferences(uid, id)).alwaysOnTop, { uid, id: a.id })).toBe(false);
  const other = "9bab1919-28c0-4c81-8fe9-d148922b9abb";
  await history.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), other); await history.reload();
  await expect.poll(() => history.evaluate(() => window.timoza!.currentAccount())).toBe(other);
  await expect.poll(() => notes().length).toBe(0); await expect(history.getByRole("button", { name: "Open task: A task", exact: true })).toHaveCount(0);
});
