import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";
let app: ElectronApplication, dashboard: Page, userData: string;
const launch = async () => {
  app = await electron.launch({
    ...(process.env.TIMOZA_PACKAGED === "1" ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE ?? "release/win-unpacked/TIMOZA.exe"), args: [] } : { args: [resolve("apps/desktop")] }),
    env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: userData },
  });
  await waitForInitialDocument(app);
  await expect.poll(() => app.windows().some((w) => w.url().startsWith("file:") && !w.url().includes("#"))).toBe(true);
  dashboard = app.windows().find((w) => w.url().startsWith("file:") && !w.url().includes("#"))!;
  await expect(dashboard.getByRole("button", { name: "Add Note", exact: true })).toBeVisible();
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(userData);
};
const notePages = () => app.windows().filter((w) => w.url().includes("#workspace="));
const makeNote = async (title: string, from?: Page) => {
  const old = new Set(notePages().map((p) => p.url()));
  if (from) {
    await from.locator(".note-options > summary").click();
    await from.getByRole("button", { name: "Create new note", exact: true }).click();
  } else await dashboard.getByRole("button", { name: "Add Note", exact: true }).click();
  await expect.poll(() => notePages().filter((p) => !old.has(p.url())).length).toBe(1);
  const page = notePages().find((p) => !old.has(p.url()))!;
  await page.getByLabel("Note title", { exact: true }).fill(title);
  await page.getByLabel("Note title", { exact: true }).press("Enter");
  const id = page.url().split("#workspace=")[1];
  await expect.poll(() => dashboard.evaluate(async (id) => {
    const uid = (await window.timoza!.currentAccount())!;
    return (await window.timoza!.read(uid)).data.workspaces.find((w) => w.id === id)?.name;
  }, id)).toBe(title);
  return { page, id };
};
const add = async (note: Page, title: string, description = "One clear next step.", deadline = "2027-01-01T18:00") => {
  await note.getByRole("button", { name: "Add Task", exact: true }).click();
  const dialog = note.getByRole("dialog", { name: "Make room for what matters", exact: true });
  await dialog.getByLabel("Task title", { exact: true }).fill(title);
  await dialog.getByLabel("Description", { exact: true }).fill(description);
  await dialog.getByLabel("Deadline", { exact: false }).fill(deadline);
  await dialog.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(note.getByRole("button", { name: title, exact: true })).toBeVisible();
};
const snapshot = () => dashboard.evaluate(async () => window.timoza!.read((await window.timoza!.currentAccount())!));
const bulk = async (id: string, count: number) => dashboard.evaluate(async ({ id, count }) => {
  const uid = (await window.timoza!.currentAccount())!;
  for (let i = 0; i < count; i++) await window.timoza!.execute(uid, { type: "createTask", workspaceId: id, input: {
    title: `Reading task ${i + 1}`, description: "Read and summarize the material. ".repeat(15), deadline: "2027-01-01T12:00:00Z", timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: [], reminderMinutes: [],
  } });
}, { id, count });
test.beforeEach(async () => {
  await mkdir(resolve(".tmp"), { recursive: true });
  userData = await mkdtemp(resolve(".tmp/multi-note-profile-"));
  await launch();
});
test.afterEach(async () => { await app?.close(); });

test("multiple tasks stay inside one note and a second note leaves the first intact", async () => {
  const study = await makeNote("Study Tasks");
  await add(study.page, "Python Research", "Complete Python fundamentals and practice. ".repeat(25));
  await add(study.page, "CSE Assignment");
  expect(notePages()).toHaveLength(1);
  expect(app.windows().filter((w) => w.url().includes("#note="))).toHaveLength(0);
  await expect(study.page.locator(".note-count")).toHaveText("2 active · 0 completed");
  await expect(study.page.locator(".note-list-description").first()).toHaveCSS("text-overflow", "ellipsis");
  const personal = await makeNote("Personal Tasks", study.page);
  await add(personal.page, "Daily reading");
  expect(notePages()).toHaveLength(2);
  await expect(study.page.getByRole("button", { name: "Python Research", exact: true })).toBeVisible();
  await expect(personal.page.getByRole("button", { name: "Python Research", exact: true })).toHaveCount(0);
  const s = await snapshot();
  expect(s.data.workspaces).toHaveLength(2);
  expect(s.data.task_cards.filter((c) => c.workspaceId === study.id)).toHaveLength(2);
  expect(s.data.task_cards.filter((c) => c.workspaceId === personal.id)).toHaveLength(1);
});

test("task menus edit, move, complete, reopen and confirm deletion while retaining history", async () => {
  const a = await makeNote("Study"), b = await makeNote("Personal");
  await add(a.page, "Editable task");
  const task = (await snapshot()).data.tasks[0];
  await a.page.getByLabel("Task options: Editable task").click();
  await a.page.getByRole("button", { name: "Edit description", exact: true }).click();
  const editor = a.page.getByRole("dialog", { name: "Task details", exact: true });
  await expect(editor.getByLabel("Description", { exact: true })).toBeFocused();
  await editor.getByLabel("Description", { exact: true }).fill("Updated description");
  await editor.getByRole("button", { name: "Save changes", exact: true }).click();
  await a.page.getByLabel("Task options: Editable task").click();
  await a.page.getByRole("button", { name: "Move to another note", exact: true }).click();
  await a.page.getByLabel("Move task destination").selectOption(b.id);
  await a.page.getByRole("button", { name: "Move task", exact: true }).click();
  await expect(a.page.getByRole("button", { name: "Editable task", exact: true })).toHaveCount(0);
  await expect(b.page.getByRole("button", { name: "Editable task", exact: true })).toBeVisible();
  expect((await snapshot()).data.tasks[0].id).toBe(task.id);
  await b.page.getByRole("checkbox", { name: "Complete Editable task", exact: true }).click();
  await expect(b.page.locator(".note-count")).toHaveText("0 active · 1 completed");
  await b.page.getByRole("button", { name: "Completed", exact: true }).click();
  await expect(b.page.locator(".countdown")).toHaveCount(0);
  await b.page.getByRole("checkbox", { name: "Reopen Editable task", exact: true }).click();
  await b.page.getByRole("button", { name: "Active", exact: true }).click();
  await b.page.getByLabel("Task options: Editable task").click();
  await b.page.getByRole("button", { name: "Delete task", exact: true }).click();
  const confirmation = b.page.getByRole("dialog", { name: "Delete task?", exact: true });
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await snapshot()).data.tasks[0].deletedAt).toBeNull();
  await b.page.getByLabel("Task options: Editable task").click();
  await b.page.getByRole("button", { name: "Delete task", exact: true }).click();
  await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
  const after = await snapshot();
  expect(after.data.tasks[0].deletedAt).toBeTruthy();
  expect(after.data.task_events.some((e) => e.kind === "completed" && e.context?.workspaceId === b.id)).toBe(true);
  expect(after.data.task_events.some((e) => e.kind === "deleted")).toBe(true);
  expect(notePages()).toHaveLength(2);
});

test("long lists scroll under a fixed header and restore each window's geometry, pin, mode and scroll", async () => {
  const a = await makeNote("Study Tasks"), b = await makeNote("Personal Tasks");
  await bulk(a.id, 20); await bulk(b.id, 2);
  const list = a.page.getByLabel("Tasks in Study Tasks", { exact: true });
  await expect(a.page.locator(".note-list-task")).toHaveCount(20);
  const header = await a.page.locator(".note-workspace-header").boundingBox();
  await list.evaluate((e) => { e.scrollTop = 450; e.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect.poll(() => a.page.evaluate(() => document.querySelector(".note-task-list")!.scrollTop)).toBeGreaterThan(0);
  expect(await a.page.locator(".note-workspace-header").boundingBox()).toEqual(header);
  expect(await list.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  const uid = (await snapshot()).userId;
  await expect.poll(() => a.page.evaluate(async ({ uid, id }) => (await window.timoza!.workspacePreferences(uid, id)).scrollTop, { uid, id: a.id })).toBeGreaterThan(0);
  await a.page.getByRole("button", { name: "Unpin note Study Tasks", exact: true }).click();
  const geometry = await app.evaluate(({ BrowserWindow }, id) => {
    const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!;
    w.setBounds({ x: 90, y: 100, width: 470, height: 560 }); return w.getBounds();
  }, a.id);
  await app.close(); await launch();
  await expect.poll(() => notePages().length).toBe(2);
  const restored = notePages().find((p) => p.url().includes(a.id))!;
  await expect(restored.getByRole("button", { name: "Pin note Study Tasks", exact: true })).toBeVisible();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds(), a.id)).toEqual(geometry);
  await expect.poll(() => restored.getByLabel("Tasks in Study Tasks", { exact: true }).evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await restored.getByLabel("Tasks in Study Tasks", { exact: true }).evaluate((e) => { e.scrollTop = 0; });
  await mkdir(resolve(".tmp/multi-note-screenshots"), { recursive: true });
  await restored.screenshot({ path: resolve(".tmp/multi-note-screenshots/windows-dark.png") });
  await dashboard.evaluate(async () => { const uid = (await window.timoza!.currentAccount())!; await window.timoza!.execute(uid, { type: "settings", patch: { theme: "light" } }); });
  await expect(restored.locator("html")).toHaveAttribute("data-theme", "light");
  await restored.screenshot({ path: resolve(".tmp/multi-note-screenshots/windows-light.png") });
  await restored.locator(".note-options > summary").click();
  await restored.getByLabel("Note display mode").selectOption("compact");
  await expect(restored.locator(".note-workspace")).toHaveClass(/mode-compact/);
  const fitted = await app.evaluate(({ BrowserWindow, screen }) => {
    const windows = BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes("#workspace="));
    for (const w of windows) w.setBounds({ x: -9000, y: -9000, width: 2400, height: 1800 });
    screen.emit("display-metrics-changed", {}, screen.getPrimaryDisplay(), ["workArea", "scaleFactor"]);
    return windows.map((w) => { const b = w.getBounds(); return screen.getAllDisplays().some(({ workArea: a }) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height); });
  });
  expect(fitted).toEqual([true, true]);
});

test("closing a note preserves its tasks; deleting it moves tasks before archiving without deleting history", async () => {
  const a = await makeNote("Study"), b = await makeNote("Personal");
  await add(a.page, "Keep this task"); const before = await snapshot();
  await a.page.getByRole("button", { name: "Close note window", exact: true }).click();
  await expect.poll(() => notePages().length).toBe(1);
  await dashboard.getByRole("button", { name: "Show note on Desktop: Study", exact: true }).click();
  await expect.poll(() => notePages().length).toBe(2);
  const reopened = notePages().find((p) => p.url().includes(a.id))!;
  await reopened.locator(".note-options > summary").click();
  await reopened.getByRole("button", { name: "Delete note…", exact: true }).click();
  const dialog = reopened.getByRole("dialog", { name: "Delete note safely?", exact: true });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await snapshot()).data.workspaces.find((w) => w.id === a.id)?.layout.closed).toBe(false);
  await reopened.getByRole("button", { name: "Delete note…", exact: true }).click();
  await reopened.getByLabel("Delete note destination").selectOption(b.id);
  await reopened.getByRole("button", { name: "Move tasks and archive note", exact: true }).click();
  await expect.poll(() => notePages().length).toBe(1);
  const after = await snapshot();
  expect(after.data.tasks).toEqual(before.data.tasks);
  expect(after.data.task_events.slice(0, before.data.task_events.length)).toEqual(before.data.task_events);
  expect(after.data.task_cards[0].workspaceId).toBe(b.id);
  await expect(b.page.getByRole("button", { name: "Keep this task", exact: true })).toBeVisible();
  await dashboard.getByLabel("Show archived notes").check();
  await dashboard.getByRole("button", { name: "Restore note Study", exact: true }).click();
  expect((await snapshot()).data.workspaces.find((w) => w.id === a.id)?.layout.closed).toBe(false);
});

test("note-scoped IPC rejects foreign tasks, global writes and malformed preferences", async () => {
  const a = await makeNote("Private note"), b = await makeNote("Other note");
  await add(b.page, "Other task"); const s = await snapshot(), task = s.data.tasks[0];
  const rejected = await a.page.evaluate(async ({ uid, a, b, task }) => {
    const operations = [
      () => window.timoza!.initializeAccount(uid),
      () => window.timoza!.execute(uid, { type: "taskAction", id: task, action: "delete" }),
      () => window.timoza!.execute(uid, { type: "workspace", id: b, name: "Unauthorized rename" }),
      () => window.timoza!.execute(uid, { type: "pull", data: {} }),
      () => window.timoza!.execute(uid, { type: "historyVisibility", ids: [], hidden: true }),
      () => window.timoza!.workspaceWindow("close", uid, b),
      () => window.timoza!.workspacePreferences(uid, a, { scrollTop: -1 }),
      () => window.timoza!.workspacePreferences(uid, a, { path: "not-allowed" } as never),
    ];
    return Promise.all(operations.map(async (op) => { try { await op(); return false; } catch { return true; } }));
  }, { uid: s.userId, a: a.id, b: b.id, task: task.id });
  expect(rejected).toEqual(Array(8).fill(true));
  expect(await a.page.evaluate(() => ({ node: typeof (window as unknown as { require?: unknown }).require, process: typeof (window as unknown as { process?: unknown }).process, role: window.timoza!.role }))).toEqual({ node: "undefined", process: "undefined", role: "workspace" });
  expect((await snapshot()).data.tasks[0].deletedAt).toBeNull();
});

test("multi-task notes restore only for their current account", async () => {
  const a = await makeNote("Account A note"), uidA = (await snapshot()).userId;
  const uidB = "9bab1919-28c0-4c81-8fe9-d148922b9abb";
  await dashboard.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), uidB); await dashboard.reload();
  await expect.poll(() => dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(uidB);
  expect(notePages()).toHaveLength(0);
  const b = await makeNote("Account B note");
  expect(await b.page.evaluate(async (uid) => { try { await window.timoza!.read(uid); return false; } catch { return true; } }, uidA)).toBe(true);
  await dashboard.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), uidA); await dashboard.reload();
  await expect.poll(() => notePages().some((p) => p.url().includes(a.id))).toBe(true);
  expect(notePages().some((p) => p.url().includes(b.id))).toBe(false);
});

test("simulated wake refreshes independent deadlines with no automatic completion", async () => {
  const note = await makeNote("Wake test");
  await add(note.page, "Expired task", "", "2027-01-01T06:01");
  await add(note.page, "Future task", "", "2027-01-02T06:00");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes("#"))!.minimize());
  await note.page.evaluate(() => { Date.now = () => Date.parse("2027-01-01T12:00:00Z"); });
  await app.evaluate(({ powerMonitor }) => { powerMonitor.emit("resume"); });
  await expect(note.page.locator(".note-list-overdue")).toHaveCount(1);
  expect((await snapshot()).data.tasks.every((t) => t.status === "open")).toBe(true);
  await expect(note.page.locator(".countdown")).toHaveCount(2);
  expect(notePages()).toHaveLength(1);
});

test("minimized display state restores, while Show on Desktop reveals the note and closing stays non-destructive", async () => {
  const note = await makeNote("Minimized note"); await add(note.page, "Retained task");
  await note.page.getByRole("button", { name: "Minimize note window", exact: true }).click();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), note.id)).toBe(true);
  await app.close(); await launch();
  await expect.poll(() => notePages().length).toBe(1);
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), note.id)).toBe(true);
  await dashboard.getByRole("button", { name: "Show note on Desktop: Minimized note", exact: true }).click();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), note.id)).toBe(false);
  const restored = notePages()[0]; await restored.getByRole("button", { name: "Close note window", exact: true }).click();
  await app.close(); await launch();
  expect(notePages()).toHaveLength(0);
  expect((await snapshot()).data.tasks).toHaveLength(1);
  expect((await snapshot()).data.workspaces[0].layout.closed).toBe(false);
});
