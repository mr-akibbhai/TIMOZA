import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";
import { makePaperNote, addPaperTask, paperOptions, paperHistory, paperPages, paperSnapshot } from "./paper-helpers";
let app: ElectronApplication, dashboard: Page, userData: string;
const launch = async () => {
  app = await electron.launch({ ...(process.env.TIMOZA_PACKAGED === "1" ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE!), args: [] } : { args: [resolve("apps/desktop")] }), env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: userData } });
  await waitForInitialDocument(app);
  dashboard = app.windows().find((w) => w.url().startsWith("file:") && !w.url().includes("#"))!;
  await expect(dashboard.getByRole("heading", { name: "Your notes", exact: true })).toBeVisible();
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(userData);
};
const snapshot = () => paperSnapshot(dashboard), notePages = () => paperPages(app);
const makeNote = (name: string) => makePaperNote(app, dashboard, name);
const add = (page: Page, name: string, description?: string, deadline?: string) => addPaperTask(dashboard, page, name, description, deadline);
test.beforeEach(async () => { userData = await mkdtemp(join(tmpdir(), "timoza-multi-paper-")); await launch(); });
test.afterEach(async () => { await app?.close(); });

test("deadline ordering, Done/reopen/archive controls and note identity persist through restart", async () => {
  const note = await makeNote("Varsity");
  await add(note.page, "A", "A syllabus", "2027-12-15T12:00"); await add(note.page, "B", "B syllabus", "2027-12-20T12:00"); await add(note.page, "D", "D syllabus", "2027-12-10T12:00");
  const before = await snapshot(), order = () => note.page.locator(".paper-task-title").allTextContents();
  await expect.poll(order).toEqual(["D", "A", "B"]);
  await note.page.getByRole("checkbox", { name: "Completed: D", exact: true }).check();
  await expect.poll(order).toEqual(["A", "B", "D"]); await expect(note.page.locator(".paper-task").last()).toHaveClass(/is-done/);
  await expect(note.page.locator(".paper-task").last().locator(".paper-task-heading").getByRole("checkbox", { name: "Completed: D" })).toBeChecked();
  await expect(note.page.locator(".paper-task").last().locator(".paper-task-title")).toHaveCSS("text-decoration-line", "line-through");
  await note.page.getByRole("checkbox", { name: "Completed: D", exact: true }).uncheck(); await expect.poll(order).toEqual(["D", "A", "B"]);
  await note.page.getByRole("button", { name: "Change deadline for A", exact: true }).click();
  const editor = note.page.getByRole("dialog", { name: "Change deadline", exact: true });
  await editor.getByLabel(/^Deadline/).fill("2027-12-09T12:00"); await editor.getByRole("button", { name: "Save deadline", exact: true }).click();
  await expect.poll(order).toEqual(["A", "D", "B"]);
  await note.page.getByRole("button", { name: "Archive A", exact: true }).click(); await expect.poll(order).toEqual(["D", "B"]);
  await paperHistory(dashboard, note.id); await dashboard.getByText("Archived tasks (1)", { exact: true }).click();
  await dashboard.getByRole("button", { name: "Restore", exact: true }).click(); await expect.poll(order).toEqual(["A", "D", "B"]);
  await note.page.getByRole("checkbox", { name: "Completed: B", exact: true }).check();
  await expect(note.page.locator(".paper-task").last()).toHaveClass(/is-done/);
  await app.close(); await launch(); await expect.poll(() => notePages().length).toBe(1); const restored = notePages()[0];
  await expect.poll(() => restored.locator(".paper-task-title").allTextContents()).toEqual(["A", "D", "B"]);
  await expect(restored.locator(".paper-task").last()).toHaveClass(/is-done/);
  const after = await snapshot(); expect(after.data.workspaces).toHaveLength(1);
  expect(after.data.tasks.map(t => t.id)).toEqual(before.data.tasks.map(t => t.id));
  expect(after.data.task_cards.map(c => c.workspaceId)).toEqual(before.data.task_cards.map(c => c.workspaceId));
  expect(await restored.evaluate(async () => { try { await window.timoza!.execute((await window.timoza!.currentAccount())!, { type: "expireTasks" }); return false; } catch { return true; } })).toBe(true);
});

test("real deadline expiry persists once without restart and Done survives relaunch", async () => {
  const note = await makeNote("Expiry"), s = await snapshot();
  const id = await dashboard.evaluate(async ({ uid, wid }) => {
    const next = await window.timoza!.execute(uid, { type: "createTask", workspaceId: wid, input: { title: "Due shortly", description: "Retain this syllabus", deadline: new Date(Date.now() + 2500).toISOString(), timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: [], reminderMinutes: [] } });
    return next.data.tasks.at(-1)!.id;
  }, { uid: s.userId, wid: note.id });
  await expect(note.page.getByRole("checkbox", { name: "Completed: Due shortly", exact: true })).toBeChecked();
  await expect(note.page.locator(".paper-task")).toHaveAttribute("data-task-state", "completed");
  await app.close(); await launch(); const after = await snapshot();
  expect(after.data.tasks.find(t => t.id === id)).toMatchObject({ id, status: "completed", description: "Retain this syllabus" });
  expect(after.data.task_events.filter(e => e.taskId === id && e.kind === "completed")).toHaveLength(1);
  await expect.poll(() => notePages().length).toBe(1);
  await expect(notePages()[0].getByRole("checkbox", { name: "Completed: Due shortly", exact: true })).toBeChecked();
});

test("multiple tasks stay inside one paper note and a second note leaves the first intact", async () => {
  const a = await makeNote("Study"); await add(a.page, "Python", "Python syllabus\nSecond line"); await add(a.page, "Assignment");
  const before = await snapshot(); expect(notePages()).toHaveLength(1); expect(app.windows().filter((p) => p.url().includes("#note="))).toHaveLength(0);
  await paperHistory(dashboard, a.id); const b = await makeNote("Personal"); await add(b.page, "Reading");
  expect(notePages()).toHaveLength(2); expect((await snapshot()).data.tasks.slice(0, 2)).toEqual(before.data.tasks);
  expect((await snapshot()).data.task_cards.filter((c) => c.workspaceId === a.id)).toHaveLength(2);
  await expect(a.page.locator(".paper-task")).toHaveCount(2); await expect(b.page.locator(".paper-task")).toHaveCount(1);
});

test("dedicated task controls edit, move, complete, restore and confirm deletion while retaining history", async () => {
  const a = await makeNote("Study"); await add(a.page, "Keep A"); await add(a.page, "Editable");
  await paperHistory(dashboard, a.id); const b = await makeNote("Personal"); await add(b.page, "Keep B");
  const task = (await snapshot()).data.tasks.find((t) => t.title === "Editable")!;
  await a.page.getByRole("button", { name: "Edit Editable", exact: true }).click();
  const editor = a.page.getByRole("dialog", { name: "Edit Task", exact: true });
  await editor.getByLabel("Syllabus (optional)", { exact: true }).fill("Updated syllabus"); await editor.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(editor).toBeHidden();
  await a.page.getByRole("button", { name: "Edit Editable", exact: true }).click();
  await editor.getByText("Task actions and activity", { exact: true }).click();
  await editor.getByLabel("Move to note").selectOption(b.id);
  await expect(a.page.getByRole("heading", { name: "Editable", exact: true })).toHaveCount(0);
  await expect(b.page.getByRole("heading", { name: "Editable", exact: true })).toBeVisible();
  await b.page.getByRole("checkbox", { name: "Completed: Editable", exact: true }).check();
  await expect(b.page.getByRole("checkbox", { name: "Completed: Editable", exact: true })).toBeChecked();
  await b.page.getByRole("checkbox", { name: "Completed: Editable", exact: true }).uncheck();
  await expect(b.page.getByRole("checkbox", { name: "Completed: Editable", exact: true })).not.toBeChecked();
  await b.page.getByRole("button", { name: "Edit Editable", exact: true }).click(); await b.page.getByRole("button", { name: "Delete task", exact: true }).click();
  const confirmation = b.page.getByRole("dialog", { name: "Delete this task?", exact: true }); await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await snapshot()).data.tasks.find((t) => t.id === task.id)?.deletedAt).toBeNull();
  await b.page.getByRole("button", { name: "Delete task", exact: true }).click(); await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
  const after = await snapshot(); expect(after.data.tasks.find((t) => t.id === task.id)).toMatchObject({ id: task.id, description: "Updated syllabus", deletedAt: expect.any(String) });
  expect(after.data.task_events.some((e) => e.taskId === task.id && e.kind === "completed" && e.context?.workspaceId === b.id)).toBe(true);
  expect(after.data.task_events.some((e) => e.taskId === task.id && e.kind === "deleted")).toBe(true); expect(notePages()).toHaveLength(2);
});

test("long lists scroll under the menu strip and restore geometry, pin, size and scroll", async () => {
  const a = await makeNote("Study"), s = await snapshot();
  await dashboard.evaluate(async ({ uid, id }) => { for (let i = 0; i < 20; i++) await window.timoza!.execute(uid, { type: "createTask", workspaceId: id, input: { title: `Reading ${i}`, description: "Syllabus", categoryId: null, deadline: "2027-12-01T12:00:00Z", timezone: "Asia/Dhaka", priority: "medium", labels: [], reminderMinutes: [] } }); }, { uid: s.userId, id: a.id });
  const list = a.page.getByLabel("Tasks in Study", { exact: true }), header = await a.page.locator(".paper-drag-strip").boundingBox();
  await list.evaluate((e) => { e.scrollTop = 450; e.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect.poll(() => dashboard.evaluate(async ({ uid, id }) => (await window.timoza!.workspacePreferences(uid, id)).scrollTop, { uid: s.userId, id: a.id })).toBeGreaterThan(0);
  expect(await a.page.locator(".paper-drag-strip").boundingBox()).toEqual(header); expect(await list.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await paperOptions(a.page);
  await expect(a.page.getByRole("checkbox", { name: "Always on top", exact: true })).toHaveCount(0);
  await dashboard.evaluate(async ({ uid, id }) => window.timoza!.workspacePreferences(uid, id, { alwaysOnTop: true }), { uid: s.userId, id: a.id });
  await expect.poll(() => dashboard.evaluate(async ({ uid, id }) => (await window.timoza!.workspacePreferences(uid, id)).alwaysOnTop, { uid: s.userId, id: a.id })).toBe(false);
  expect(await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isAlwaysOnTop(), a.id)).toBe(false);
  const bounds = await app.evaluate(({ BrowserWindow }, id) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!; w.emit("will-resize", { preventDefault() {} }, w.getBounds(), {}); w.setBounds({ x: 90, y: 100, width: 470, height: 560 }); return w.getBounds(); }, a.id);
  await app.close(); await launch(); await expect.poll(() => notePages().length).toBe(1);
  const restored = notePages()[0]; await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds(), a.id)).toEqual(bounds);
  await expect.poll(() => restored.getByLabel("Tasks in Study", { exact: true }).evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await paperOptions(restored); await expect(restored.getByRole("checkbox", { name: "Always on top", exact: true })).toHaveCount(0);
  await restored.getByLabel("Note display mode", { exact: true }).selectOption("compact");
  await expect.poll(() => dashboard.evaluate(async ({ uid, id }) => (await window.timoza!.workspacePreferences(uid, id)).mode, { uid: s.userId, id: a.id })).toBe("compact");
});

test("closing preserves tasks; archiving moves records without deleting task or history data", async () => {
  const a = await makeNote("Study"); await add(a.page, "Keep this task"); await paperHistory(dashboard, a.id); const b = await makeNote("Personal");
  const before = await snapshot(); await paperOptions(a.page); await a.page.getByRole("button", { name: "Close note", exact: true }).click();
  await expect.poll(() => notePages().length).toBe(1); expect((await snapshot()).data.tasks).toEqual(before.data.tasks);
  await dashboard.evaluate(async ({ uid, a, b }) => window.timoza!.execute(uid, { type: "archiveWorkspace", id: a, destinationId: b }), { uid: before.userId, a: a.id, b: b.id });
  const after = await snapshot(); expect(after.data.tasks).toEqual(before.data.tasks); expect(after.data.task_events.slice(0, before.data.task_events.length)).toEqual(before.data.task_events);
  expect(after.data.task_cards[0].workspaceId).toBe(b.id); expect(after.data.workspaces.find((w) => w.id === a.id)?.layout.closed).toBe(true);
  await expect(b.page.getByRole("heading", { name: "Keep this task", exact: true })).toBeVisible();
});

test("note-scoped IPC rejects foreign tasks, global writes, foreign History and malformed geometry", async () => {
  const a = await makeNote("Private"), b = await makeNote("Other"); await add(b.page, "Other task"); const s = await snapshot();
  const rejected = await a.page.evaluate(async ({ uid, a, b, task }) => {
    const calls = [() => window.timoza!.initializeAccount(uid), () => window.timoza!.execute(uid, { type: "taskAction", id: task, action: "delete" }), () => window.timoza!.execute(uid, { type: "workspace", id: b, name: "forged" }), () => window.timoza!.execute(uid, { type: "pull", data: {} }), () => window.timoza!.execute(uid, { type: "historyVisibility", ids: [], hidden: true }), () => window.timoza!.workspaceWindow("close", uid, b), () => window.timoza!.workspacePreferences(uid, a, { scrollTop: -1 }), () => window.timoza!.workspacePreferences(uid, a, { path: "forged" } as never), () => window.timoza!.history(uid, b), () => window.timoza!.fitWorkspace(uid, b, 400), () => window.timoza!.execute(uid, { type: "restoreTask", id: task })];
    return Promise.all(calls.map(async (call) => { try { await call(); return false; } catch { return true; } }));
  }, { uid: s.userId, a: a.id, b: b.id, task: s.data.tasks[0].id });
  expect(rejected).toEqual(Array(11).fill(true)); expect((await snapshot()).data.tasks[0].deletedAt).toBeNull();
  expect(await a.page.evaluate(() => ({ node: typeof (window as unknown as { require?: unknown }).require, process: typeof (window as unknown as { process?: unknown }).process, role: window.timoza!.role }))).toEqual({ node: "undefined", process: "undefined", role: "workspace" });
});

test("multi-task notes restore only for their current account", async () => {
  const a = await makeNote("A"); await add(a.page, "A task"); const uidA = (await snapshot()).userId, uidB = "9bab1919-28c0-4c81-8fe9-d148922b9abb";
  await dashboard.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), uidB); await dashboard.reload(); await expect.poll(() => dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(uidB); expect(notePages()).toHaveLength(0);
  const b = await makeNote("B"); await add(b.page, "B task");
  expect(await b.page.evaluate(async (uid) => { try { await window.timoza!.read(uid); return false; } catch { return true; } }, uidA)).toBe(true);
  await dashboard.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), uidA); await dashboard.reload(); await expect.poll(() => notePages().some((p) => p.url().includes(a.id))).toBe(true); expect(notePages().some((p) => p.url().includes(b.id))).toBe(false);
});

test("simulated wake completes only expired deadlines and retains Done tasks in their note", async () => {
  const a = await makeNote("Wake"); await add(a.page, "Expired", "", "2027-01-01T06:01"); await add(a.page, "Future", "", "2027-01-02T06:00");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes("#"))!.minimize());
  await a.page.evaluate(() => { Date.now = () => Date.parse("2027-01-01T12:00:00Z"); }); await app.evaluate(({ powerMonitor }) => { Date.now = () => Date.parse("2027-01-01T12:00:00Z"); powerMonitor.emit("resume"); });
  await expect(a.page.locator('.paper-task[data-task-state="completed"]')).toHaveCount(1); await expect(a.page.locator(".countdown")).toHaveCount(1);
  expect((await snapshot()).data.tasks.find((t) => t.title === "Expired")?.status).toBe("completed");
  expect((await snapshot()).data.tasks.find((t) => t.title === "Future")?.status).toBe("open"); expect(notePages()).toHaveLength(1);
});

test("minimized state restores; Show on Desktop reveals it and close stays non-destructive", async () => {
  const a = await makeNote("Minimized"); await add(a.page, "Retained"); await a.page.getByRole("button", { name: "Minimize TIMOZA window", exact: true }).click();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), a.id)).toBe(true);
  await app.close(); await launch(); await expect.poll(() => notePages().length).toBe(1); await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), a.id)).toBe(true);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => !w.webContents.getURL().includes("#"))?.focus());
  const reopen = dashboard.getByRole("button", { name: "Open Minimized on desktop", exact: true });
  await expect(reopen).toBeVisible();
  await expect(reopen).toBeEnabled();
  await reopen.press("Enter");
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), a.id)).toBe(false);
  await paperOptions(notePages()[0]); await notePages()[0].getByRole("button", { name: "Close note", exact: true }).click(); await app.close(); await launch(); expect(notePages()).toHaveLength(0); expect((await snapshot()).data.tasks).toHaveLength(1); expect((await snapshot()).data.workspaces[0].layout.closed).toBe(false);
});

test("display changes keep all native paper windows within the available work areas", async () => {
  const a = await makeNote("A"); await add(a.page, "A"); await paperHistory(dashboard, a.id); const b = await makeNote("B"); await add(b.page, "B");
  const fitted = await app.evaluate(({ BrowserWindow, screen }) => {
    const windows = BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes("#workspace=")); for (const w of windows) w.setBounds({ x: -9000, y: -9000, width: 2400, height: 1800 }); screen.emit("display-metrics-changed", {}, screen.getPrimaryDisplay(), ["workArea", "scaleFactor"]);
    return windows.map((w) => { const b = w.getBounds(); return screen.getAllDisplays().some(({ workArea: a }) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height); });
  }); expect(fitted).toEqual([true, true]);
});
