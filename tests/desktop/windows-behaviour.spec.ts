import { _electron as electron, test, expect, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ChildProcess } from "node:child_process";
import { waitForInitialDocument } from "./readiness";
let app: ElectronApplication, main: Page;
let nativeProcess: ChildProcess;
test.beforeEach(async () => {
  const profile = await mkdtemp(join(tmpdir(), "timoza-normal-window-"));
  app = await electron.launch({ ...(process.env.TIMOZA_PACKAGED === "1" ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE!), args: [] } : { args: [resolve("apps/desktop")] }), env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: profile } });
  nativeProcess = app.process();
  await waitForInitialDocument(app); main = app.windows().find(p => p.url().startsWith("file:") && !p.url().includes("#"))!;
  await expect(main.getByRole("heading", { name: "Your notes", exact: true })).toBeVisible();
  expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(profile);
});
test.afterEach(async () => { if (nativeProcess?.exitCode === null) await app.close(); });
test("retired widget actions cannot create a native window", async () => {
  const initial = app.windows().length;
  for (const action of ["show", "toggle"] as const) {
    const rejected = await main.evaluate(async action => {
      try { await window.timoza!.widget(action); return false; } catch { return true; }
    }, action);
    expect(rejected).toBe(true);
  }
  expect(app.windows()).toHaveLength(initial);
});
test("normal window controls minimize, hide without quitting, and restore through Show Window's handler", async () => {
  const snapshot = () => main.evaluate(async () => window.timoza!.read((await window.timoza!.currentAccount())!));
  const before = await snapshot();
  const nativeState = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(w => !/#(?:workspace|note)=/.test(w.webContents.getURL()))!; return { top: w.isAlwaysOnTop(), minimized: w.isMinimized(), visible: w.isVisible(), focused: w.isFocused() }; });
  expect((await nativeState()).top).toBe(false);
  await main.getByRole("button", { name: "Minimize TIMOZA window", exact: true }).click();
  await expect.poll(async () => (await nativeState()).minimized).toBe(true);
  await main.evaluate(() => window.timoza!.widget("dashboard"));
  await expect.poll(async () => (await nativeState()).minimized).toBe(false);
  await main.getByRole("button", { name: "Hide TIMOZA window", exact: true }).click();
  await expect.poll(async () => (await nativeState()).visible).toBe(false);
  expect(app.process().exitCode).toBeNull(); expect((await snapshot()).data).toEqual(before.data);
  await main.evaluate(() => window.timoza!.widget("dashboard"));
  await expect.poll(nativeState).toEqual({ top: false, minimized: false, visible: true, focused: true });
  expect(await main.evaluate(async () => { try { await window.timoza!.windowControl("quit" as never); return false; } catch { return true; } })).toBe(true);
  expect((await snapshot()).data).toEqual(before.data);
});
test("intentional native exit closes the process, unlike the X hide control", async () => {
  const closed = app.waitForEvent("close");
  await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 100); });
  await closed;
  await expect.poll(() => nativeProcess.exitCode).toBe(0);
});
