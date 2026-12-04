import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";

test.skip(process.platform !== "win32", "Windows login startup");
let app: ElectronApplication;
let dashboard: Page;
let userData: string;
const packaged = process.env.TIMOZA_PACKAGED === "1";
const args = (startup: boolean) => [
  ...(packaged ? [] : [resolve("apps/desktop")]),
  ...(startup ? ["--startup-sticky"] : []),
];
const env = () => ({
  ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: userData, TIMOZA_TEST_SINGLE_INSTANCE: "1",
});

test.beforeEach(async () => { userData = await mkdtemp(join(tmpdir(), "timoza-startup-")); });
test.afterEach(async () => { await app?.close(); });

async function launch(startup = false) {
  app = await electron.launch({
    executablePath: packaged ? resolve(process.env.TIMOZA_TEST_EXECUTABLE!) : undefined,
    args: args(startup), env: env(),
  });
  await waitForInitialDocument(app);
  dashboard = app.windows().find(page => page.url().startsWith("file:") && !page.url().includes("#"))!;
  await expect.poll(() => dashboard.evaluate(() => window.timoza!.currentAccount())).toBeTruthy();
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(userData);
}

async function noteWindow() {
  await expect.poll(() => app.windows().filter(page => page.url().includes("#workspace=")).length).toBe(1);
  return app.windows().find(page => page.url().includes("#workspace="))!;
}

async function visibleWindows() {
  return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
    .filter(window => window.isVisible() && !window.isMinimized())
    .map(window => new URL(window.webContents.getURL()).hash));
}

async function signalStartup() {
  const executable = await app.evaluate(({ app }) => app.getPath("exe"));
  await new Promise<void>((resolve, reject) => {
    const child = spawn(executable, args(true), { env: env(), stdio: "ignore", windowsHide: true });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolve() : reject(Error("Startup process returned " + code)));
  });
}

test("first login shows an empty native note and keeps the dashboard hidden", async () => {
  await launch(true);
  const note = await noteWindow();
  await expect(note.getByRole("button", { name: "Add Task" })).toBeVisible();
  await expect.poll(visibleWindows).toEqual([new URL(note.url()).hash]);
  expect(await dashboard.evaluate(() => window.timoza!.startupPreference())).toBe(true);
  expect(await note.evaluate(async () => {
    try { await window.timoza!.startupPreference(false); return false; }
    catch { return true; }
  })).toBe(true);
});

test("login reopens the existing profile's minimized note with its data, theme and saved bounds", async () => {
  await writeFile(join(userData, "widget.json"), JSON.stringify({
    expanded: false, alwaysOnTop: false, opacity: 1, startup: true,
  }));
  await launch();
  const ids = await dashboard.evaluate(async () => {
    const bridge = window.timoza!;
    const uid = (await bridge.currentAccount())!;
    await bridge.execute(uid, { type: "settings", patch: { theme: "dark" } });
    const data = await bridge.execute(uid, { type: "workspace", name: "Saved before shutdown" });
    const noteId = data.data.workspaces.at(-1)!.id;
    const next = await bridge.execute(uid, { type: "createTask", workspaceId: noteId, input: {
      title: "Keep my task", description: "Keep my syllabus", categoryId: null,
      deadline: "2090-12-01T12:00:00Z", timezone: "Asia/Dhaka", priority: "medium",
      labels: [], reminderMinutes: [],
    } });
    await bridge.workspaceWindow("open", uid, noteId);
    return { uid, noteId, taskId: next.data.tasks.at(-1)!.id };
  });
  const note = await noteWindow();
  await expect(note.getByRole("heading", { name: "Keep my task" })).toBeVisible();
  await note.evaluate(async ({ uid, noteId }) => {
    await window.timoza!.workspacePreferences(uid, noteId, { mode: "compact" });
    await window.timoza!.windowControl("minimize");
  }, ids);
  const before = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes("#workspace="))!;
    return { bounds: window.getNormalBounds(), pin: window.isAlwaysOnTop() };
  });
  await app.close();
  await launch(true);
  const restored = await noteWindow();
  expect(new URL(restored.url()).hash).toBe("#workspace=" + ids.noteId);
  await expect(restored.getByTestId("paper-task-" + ids.taskId)).toBeVisible();
  await expect(restored.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(visibleWindows).toEqual([new URL(restored.url()).hash]);
  expect(await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes("#workspace="))!;
    return { bounds: window.getNormalBounds(), pin: window.isAlwaysOnTop() };
  })).toEqual(before);
});

test("startup toggle, single instance, close-to-tray and tray reopen", async () => {
  await launch();
  await expect.poll(visibleWindows).toEqual([""]);
  await dashboard.getByRole("button", { name: "Settings", exact: true }).click();
  const startup = dashboard.getByRole("checkbox", { name: "Open Sticky Note when Windows starts" });
  await expect(startup).toBeChecked();
  await startup.click();
  await expect(startup).not.toBeChecked();
  expect(JSON.parse(await readFile(join(userData, "widget.json"), "utf8")).startup).toBe(false);
  await app.close();
  await launch();
  await dashboard.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(startupFor(dashboard)).not.toBeChecked();
  await signalStartup();
  expect(app.windows()).toHaveLength(1);
  await startupFor(dashboard).click();
  await expect(startupFor(dashboard)).toBeChecked();

  // Capture the real tray menu as it is rebuilt by the production preference handler.
  await app.evaluate(({ Tray }) => {
    const original = Tray.prototype.setContextMenu;
    const state = globalThis as typeof globalThis & { startupTrayMenu?: Electron.Menu | null };
    Tray.prototype.setContextMenu = function(menu) {
      state.startupTrayMenu = menu;
      Tray.prototype.setContextMenu = original;
      original.call(this, menu);
    };
  });
  await dashboard.evaluate(async () => {
    await window.timoza!.startupPreference(true);
    await window.timoza!.windowControl("hide");
  });
  await signalStartup();
  const note = await noteWindow();
  const hash = new URL(note.url()).hash;
  await expect.poll(visibleWindows).toEqual([hash]);
  await signalStartup();
  expect(await noteWindow()).toBe(note);
  await note.getByRole("button", { name: "Hide TIMOZA window" }).click();
  await expect.poll(visibleWindows).toEqual([]);
  await app.evaluate(() => {
    const state = globalThis as typeof globalThis & { startupTrayMenu?: Electron.Menu | null };
    const item = state.startupTrayMenu?.items.find(item => item.label === "Show Sticky Note");
    if (!item) throw Error("Sticky Note tray action missing");
    Reflect.apply(item.click, item, []);
  });
  await expect.poll(visibleWindows).toEqual([hash]);
  expect(await noteWindow()).toBe(note);
});

function startupFor(page: Page) {
  return page.getByRole("checkbox", { name: "Open Sticky Note when Windows starts" });
}
