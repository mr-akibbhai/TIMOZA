import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openAdvancedTools, waitForInitialDocument } from "./readiness";

let app: ElectronApplication, dashboard: Page, userData: string;
const launch = async (hidden = false) => {
  app = await electron.launch({
    ...(process.env.TIMOZA_PACKAGED === "1"
      ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE ?? "release/win-unpacked/TIMOZA.exe"), args: hidden ? ["--hidden"] : [] }
      : { args: [resolve("apps/desktop"), ...(hidden ? ["--hidden"] : [])] }),
    env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: userData },
  });
  await waitForInitialDocument(app);
  await expect.poll(() => app.windows().some((w) => w.url().startsWith("file:") && !w.url().includes("#"))).toBe(true);
  dashboard = app.windows().find((w) => w.url().startsWith("file:") && !w.url().includes("#"))!;
  await dashboard.waitForLoadState("domcontentloaded");
  await expect.poll(() => dashboard.evaluate(() => window.timoza!.currentAccount())).toBeTruthy();
  // Clicking a hidden window would itself reveal it and invalidate the startup check.
  if (!hidden) await openAdvancedTools(dashboard);
  await dashboard.evaluate(() => window.timoza!.widget("show"));
  await expect.poll(() => app.windows().some((w) => w.url().includes("#widget"))).toBe(true);
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(userData);
};
const fixture = (title: string) => dashboard.evaluate(async (title) => {
  const uid = (await window.timoza!.currentAccount())!;
  const next = await window.timoza!.execute(uid, { type: "createTask", input: {
    title, description: "Preserve this task and its UUID", categoryId: null,
    deadline: "2027-12-01T12:00:00Z", timezone: "Asia/Dhaka", priority: "medium", labels: [], reminderMinutes: [],
  } });
  return { uid, id: next.data.tasks.at(-1)!.id };
}, title);
const show = async (task: { uid: string; id: string }) => {
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("open", uid, id), task);
  await expect.poll(() => app.windows().filter((w) => w.url().includes(`#note=${task.id}`)).length).toBe(1);
  const page = app.windows().find((w) => w.url().includes(`#note=${task.id}`))!;
  await expect(page.locator(".paper-task-title")).toBeVisible();
  return page;
};
const switchLocalWorkspace = async (uid: string) => {
  // Local fixture identities only: this neither creates nor signs into a Supabase account.
  await dashboard.evaluate((uid) => localStorage.setItem("timoza-local-id", uid), uid);
  await dashboard.reload();
  await expect.poll(() => dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(uid);
  await openAdvancedTools(dashboard);
  await expect(dashboard.getByRole("button", { name: "New task", exact: true })).toBeVisible();
};

test.beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), "timoza-phase1-"));
  await launch();
});
test.afterEach(async () => { await app?.close(); }); // Retain isolated fixtures for diagnosis.

test("explicit legacy task windows remain unique, normal-layer, readable and dismissible", async () => {
  const task = await fixture("Phase 1 native task");
  const reveal = () => dashboard.evaluate(({ uid, id }) => window.timoza!.note("open", uid, id), task);
  await reveal();
  const note = await show(task);
  await reveal();
  expect(app.windows().filter((w) => w.url().includes(`#note=${task.id}`))).toHaveLength(1);
  expect(await dashboard.evaluate(({ uid, id }) => window.timoza!.noteState(uid, id), task)).toEqual({ alwaysOnTop: false });
  await expect(note.locator(".paper-countdown")).toHaveAttribute("title", /Deadline:/);
  await expect(note.locator(".paper-countdown")).toHaveAttribute("data-deadline", "2027-12-01T12:00:00Z");
  await expect(note.locator(".paper-countdown")).toBeVisible();
  await expect(note.locator(".paper-task")).toHaveAttribute("data-task-state", "upcoming");
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("topmost", uid, id, false), task);
  expect(await dashboard.evaluate(({ uid, id }) => window.timoza!.noteState(uid, id), task)).toEqual({ alwaysOnTop: false });
  await dashboard.evaluate(({ uid, id }) => window.timoza!.execute(uid, { type: "taskCard", taskId: id, layout: { mode: "compact", width: 340, height: 300 } }), task);
  await expect.poll(() => note.evaluate(() => {
    const elements = document.querySelectorAll(".paper-task-title, .paper-countdown");
    return [...elements].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  })).toBe(true);
  await note.getByRole("button", { name: "Task actions: Phase 1 native task", exact: true }).click();
  await note.getByRole("menuitem", { name: "Edit task", exact: true }).click();
  await expect(note.getByRole("dialog").getByLabel("Task title")).toHaveValue("Phase 1 native task");
  await note.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("close", uid, id), task);
  await expect.poll(() => app.windows().filter((w) => w.url().includes(`#note=${task.id}`)).length).toBe(0);
  const snapshot = await dashboard.evaluate(({ uid }) => window.timoza!.read(uid), task);
  expect(snapshot.data.tasks.find((t) => t.id === task.id)?.status).toBe("open");
  await show(task);
  await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.minimize(), task.id);
  await reveal();
  expect(await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.isMinimized(), task.id)).toBe(false);
});

test("open notes and manually resized Mini survive hidden restart without changing task UUIDs or the outbox", async () => {
  const task = await fixture("Restored native task");
  await show(task);
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("topmost", uid, id, false), task);
  const bounds = await app.evaluate(({ BrowserWindow }, id) => {
    const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!;
    w.setBounds({ x: 90, y: 100, width: 490, height: 530 });
    return w.getBounds();
  }, task.id);
  const mini = await app.evaluate(({ BrowserWindow, screen }) => {
    const area = screen.getPrimaryDisplay().workArea;
    const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("#widget"))!;
    w.setBounds({
      x: area.x + 40,
      y: area.y + 80,
      width: 430,
      height: 510,
    });
    return w.getBounds();
  });
  await dashboard.evaluate(() => window.timoza!.preferences({ expanded: false, alwaysOnTop: true, opacity: 0.9, startup: false }));
  const before = await dashboard.evaluate(({ uid }) => window.timoza!.read(uid), task);
  await app.close();
  // This obsolete file must never act as an authentication/account selector.
  await writeFile(join(userData, "active-user.json"), JSON.stringify("9bab1919-28c0-4c81-8fe9-d148922b9abb"));
  await launch(true);
  await expect.poll(() => app.windows().filter((w) => w.url().includes(`#note=${task.id}`)).length).toBe(1);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith("file:") && !w.webContents.getURL().includes("#"))!.isVisible())).toBe(false);
  const restored = app.windows().find((w) => w.url().includes(`#note=${task.id}`))!;
  await expect(restored.locator(".paper-task-title")).toBeVisible();
  expect(await dashboard.evaluate(({ uid, id }) => window.timoza!.noteState(uid, id), task)).toEqual({ alwaysOnTop: false });
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))!.getBounds(), task.id)).toEqual(bounds);
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("#widget"))!.getBounds())).toEqual(mini);
  const after = await dashboard.evaluate(({ uid }) => window.timoza!.read(uid), task);
  expect(after.data.tasks.find((t) => t.id === task.id)).toEqual(before.data.tasks.find((t) => t.id === task.id));
  expect(after.operations.map((o) => o.id)).toEqual(before.operations.map((o) => o.id));
  const saved = JSON.parse(await readFile(join(userData, "native-windows.json"), "utf8"));
  expect(saved.notes[`${task.uid}:${task.id}`].open).toBe(true);
  await app.close(); await launch();
  await expect.poll(() => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(id))?.getBounds(), task.id)).toEqual(bounds);
});

test("account switches restore only their own windows and reject stale or auxiliary account IPC", async () => {
  const a = await fixture("Account A private task");
  await show(a);
  const second = "9bab1919-28c0-4c81-8fe9-d148922b9abb";
  await switchLocalWorkspace(second);
  expect(app.windows().some((w) => w.url().includes(a.id))).toBe(false);
  const b = await fixture("Account B private task"), note = await show(b);
  const foreignWorkspace = await dashboard.evaluate(async (uid) => (await window.timoza!.execute(uid, { type: "workspace", name: "Another private note" })).data.workspaces.at(-1)!.id, b.uid);
  const blocked = await note.evaluate(async ({ a, b, foreignWorkspace }) => {
    const requests = [
      () => window.timoza!.initializeAccount(a.uid),
      () => window.timoza!.read(a.uid),
      () => window.timoza!.execute(a.uid, { type: "maintain" }),
      () => window.timoza!.note("open", a.uid, a.id),
      () => window.timoza!.note("close", b.uid, a.id),
      () => window.timoza!.note("topmost", b.uid, b.id, "yes" as never),
      () => window.timoza!.history(b.uid, foreignWorkspace),
    ];
    return Promise.all(requests.map(async (request) => { try { await request(); return false; } catch { return true; } }));
  }, { a, b, foreignWorkspace });
  expect(blocked).toEqual([true, true, true, true, true, true, true]);
  await expect.poll(() => app.windows().some((w) => w.url().includes("#widget"))).toBe(true);
  const widget = app.windows().find((w) => w.url().includes("#widget"))!;
  expect(await widget.evaluate(async () => { try { await window.timoza!.initializeAccount(null); return false; } catch { return true; } })).toBe(true);
  expect(await dashboard.evaluate(async (a) => { try { await window.timoza!.read(a.uid); return false; } catch { return true; } }, a)).toBe(true);
  expect(await dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(second);
  await switchLocalWorkspace(a.uid);
  await expect.poll(() => app.windows().some((w) => w.url().includes(a.id))).toBe(true);
  expect(app.windows().some((w) => w.url().includes(b.id))).toBe(false);
  await dashboard.evaluate(() => window.timoza!.initializeAccount(null));
  expect(app.windows().some((w) => w.url().includes("#note="))).toBe(false);
  expect(await dashboard.evaluate(async (a) => { try { await window.timoza!.read(a.uid); return false; } catch { return true; } }, a)).toBe(true);
});

test("dismissed/deleted notes stay closed while Done notes and their history survive restart", async () => {
  const closed = await fixture("Dismissed task"), completed = await fixture("Completed task"), deleted = await fixture("Deleted task");
  await show(closed); const completedNote = await show(completed); await show(deleted);
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("close", uid, id), closed);
  await completedNote.getByRole("button", { name: "Task actions: Completed task", exact: true }).click();
  await completedNote.getByRole("menuitem", { name: "Done", exact: true }).click();
  await dashboard.evaluate(({ uid, id }) => window.timoza!.execute(uid, { type: "taskAction", id, action: "delete" }), deleted);
  await expect.poll(() => app.windows().filter((w) => w.url().includes("#note=")).length).toBe(1);
  await app.close(); await launch();
  await expect.poll(() => app.windows().filter((w) => w.url().includes("#note=")).length).toBe(1);
  expect(app.windows().find((w) => w.url().includes("#note="))!.url()).toContain(completed.id);
  const snapshot = await dashboard.evaluate(({ uid }) => window.timoza!.read(uid), completed);
  expect(snapshot.data.tasks.find((t) => t.id === closed.id)?.status).toBe("open");
  expect(snapshot.data.tasks.find((t) => t.id === completed.id)?.status).toBe("completed");
  expect(snapshot.data.tasks.find((t) => t.id === deleted.id)?.deletedAt).toBeTruthy();
  expect(snapshot.data.task_events.some((h) => h.taskId === completed.id && h.kind === "completed")).toBe(true);
  // A Done task remains available without creating another window.
  const page = await show(completed);
  await expect(page.locator(".paper-task")).toHaveAttribute("data-task-state", "completed");
});

test("native notes refresh immediately after simulated wake and clock changes with the dashboard minimized", async () => {
  const task = await fixture("Wake countdown task"), note = await show(task);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes("#"))!.minimize());
  await note.evaluate(() => {
    const actual = Date.now;
    (window as unknown as { restoreClock: () => void }).restoreClock = () => { Date.now = actual; };
    Date.now = () => Date.parse("2028-01-01T00:00:00Z");
  });
  await app.evaluate(({ powerMonitor }) => { Date.now = () => Date.parse("2028-01-01T00:00:00Z"); powerMonitor.emit("resume"); });
  await expect(note.locator(".paper-task")).toHaveAttribute("data-task-state", "completed");
  await expect(note.locator(".paper-done-label")).toHaveText("Done");
  await note.evaluate(() => { Date.now = () => Date.parse("2027-12-01T11:59:30Z"); window.dispatchEvent(new Event("focus")); });
  await expect(note.locator(".paper-task")).toHaveAttribute("data-task-state", "completed");
  const s = await dashboard.evaluate(({ uid }) => window.timoza!.read(uid), task);
  expect(s.data.tasks.find((t) => t.id === task.id)?.status).toBe("completed");
  expect(s.data.tasks.find((t) => t.id === task.id)?.deadline).toBe("2027-12-01T12:00:00Z");
  await note.evaluate(() => (window as unknown as { restoreClock: () => void }).restoreClock());
});

test("display change recovery fits the entire note and Mini inside the available work area", async () => {
  const task = await fixture("Display recovery task"); await show(task);
  const result = await app.evaluate(({ BrowserWindow, screen }) => {
    const windows = BrowserWindow.getAllWindows().filter((w) => /#(note=|widget)/.test(w.webContents.getURL()));
    for (const w of windows) w.setBounds({ x: -9000, y: -9000, width: 2400, height: 1800 });
    screen.emit("display-metrics-changed", {}, screen.getPrimaryDisplay(), ["workArea"]);
    const areas = screen.getAllDisplays().map((d) => d.workArea);
    return windows.map((w) => { const b = w.getBounds(); return areas.some((a) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height); });
  });
  expect(result).toEqual([true, true]);
});

test("an unregistered native renderer cannot use account/data IPC and app windows deny popups", async () => {
  const task = await fixture("IPC sender fixture"), note = await show(task);
  await note.evaluate(() => { window.open("https://timoza-test.invalid/"); });
  expect(app.windows()).toHaveLength(3);
  await app.evaluate(async ({ BrowserWindow, app }) => {
    const w = new BrowserWindow({ show: false, webPreferences: {
      preload: `${app.getAppPath()}/build/preload.cjs`, contextIsolation: true, nodeIntegration: false, sandbox: true,
    } });
    await w.loadFile(`${app.getAppPath()}/build/renderer/index.html`, { hash: "unregistered-test-window" });
  });
  const stranger = app.windows().find((w) => w.url().includes("#unregistered-test-window"))!;
  const rejected = await stranger.evaluate(async ({ uid }) => {
    const calls = [() => window.timoza!.currentAccount(), () => window.timoza!.initializeAccount(uid),
      () => window.timoza!.read(uid), () => window.timoza!.execute(uid, { type: "maintain" })];
    return Promise.all(calls.map(async (call) => { try { await call(); return false; } catch { return true; } }));
  }, task);
  expect(rejected).toEqual([true, true, true, true]);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("#unregistered-test-window"))!.destroy());
  expect(await dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(task.uid);
});

test("reloading the dashboard Sticky widget page cannot change its native account-controller role", async () => {
  const task = await fixture("Role persistence task"); await show(task);
  await dashboard.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Sticky widget", exact: true }).click();
  await dashboard.reload();
  await expect(dashboard.getByRole("heading", { name: "Keep your next step in sight." })).toBeVisible();
  expect(await dashboard.evaluate(() => window.timoza!.role)).toBe("dashboard");
  expect(await dashboard.evaluate(() => window.timoza!.currentAccount())).toBe(task.uid);
  await expect.poll(() => app.windows().some((w) => w.url().includes(task.id))).toBe(true);
  const note = app.windows().find((w) => w.url().includes(task.id))!;
  await expect(note.locator(".paper-task-title")).toBeVisible();
});
