import { dueReminders } from "@timoza/notifications";
import { settingsSchema, type Settings } from "@timoza/types";
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  screen,
  session,
  Tray,
  dialog,
} from "electron";
import { spawn } from 'node:child_process';
import { UpdateManager } from './updates';
import { existsSync, readFileSync } from "node:fs";
import { atomicReplace } from "./atomic-file";
import { join } from "node:path";
import { z } from "zod";
import { SqliteStore } from "./sqlite";
import { validateCommand, needsExpiryCompletion } from "@timoza/core";
import { trayWindowActions } from "./tray-actions";
import { PRODUCT_VERSION_LABEL, UNNAMED_NOTE } from "@timoza/utils";
import { fitBounds, shouldRestoreTask, WindowStateStore, workspacePreferenceSchema, type Bounds } from "./window-state";
import { assertWorkspaceCommand } from "./workspace-policy";
let dashboard: BrowserWindow | null = null,
  tray: Tray | null = null,
  quitting = false,
  store: SqliteStore,
  activeUser: string | null = null;
let prefs: Settings["widget"] = {
  expanded: false,
  alwaysOnTop: false,
  opacity: 1,
  startup: true,
};
const file = () => join(__dirname, "renderer", "index.html");
const noteWindows = new Map<
  string,
  { window: BrowserWindow; userId: string; taskId: string }
>();
const workspaceWindows = new Map<string, { window: BrowserWindow; userId: string; workspaceId: string }>();
let windowState: WindowStateStore;
let updates: UpdateManager;
const workAreas = () => [
  screen.getPrimaryDisplay().workArea,
  ...screen.getAllDisplays().filter((d) => d.id !== screen.getPrimaryDisplay().id).map((d) => d.workArea),
];
const fitted = (bounds: Bounds) => fitBounds(bounds, workAreas());
function applyBounds(window: BrowserWindow, requested: Bounds) {
  const [maxWidth, maxHeight] = window.getMaximumSize();
  const target = fitted({ ...requested,
    width: maxWidth ? Math.min(requested.width, maxWidth) : requested.width,
    height: maxHeight ? Math.min(requested.height, maxHeight) : requested.height,
  });
  let candidate = { ...target };
  // At fractional Windows DPI, setBounds/getBounds can round the frame outward.
  // Correct against the measured outer frame rather than accumulating that drift.
  for (let attempt = 0; attempt < 4; attempt++) {
    window.setBounds(candidate);
    const actual = window.getBounds();
    if (Object.keys(target).every((k) => actual[k as keyof Bounds] === target[k as keyof Bounds])) break;
    candidate = {
      x: candidate.x + target.x - actual.x,
      y: candidate.y + target.y - actual.y,
      width: Math.max(1, candidate.width + target.width - actual.width),
      height: Math.max(1, candidate.height + target.height - actual.height),
    };
  }
}
function saveWindowState() {
  try { windowState.save(); }
  catch { console.error("Unable to save native window preferences. Task storage is unaffected."); }
}
function captureNote(key: string, window: BrowserWindow) {
  if (window.isDestroyed() || !windowState.notes[key]) return;
  windowState.notes[key].bounds = fitted(window.getNormalBounds());
}
function captureWorkspace(key: string, window: BrowserWindow) {
  if (!window.isDestroyed() && windowState.workspaces[key])
    windowState.workspaces[key].bounds = fitted(window.getNormalBounds());
}
function boundWorkspace(event: Electron.IpcMainInvokeEvent) {
  return [...workspaceWindows.values()].find((n) => n.window.webContents === event.sender);
}
function boundNote(event: Electron.IpcMainInvokeEvent) {
  return [...noteWindows.values()].find(
    (n) => n.window.webContents === event.sender,
  );
}
function checkNoteUser(event: Electron.IpcMainInvokeEvent, userId: string) {
  const note = boundNote(event);
  if (note && note.userId !== userId) throw Error("Note account mismatch");
  const workspace = boundWorkspace(event);
  if (workspace && workspace.userId !== userId) throw Error("Note account mismatch");
}
function openWorkspace(userId: string, workspaceId: string, restoring = false) {
  const snapshot = store.read(userId);
  const workspace = snapshot.data.workspaces.find((w) => w.id === workspaceId && !w.layout.closed);
  if (!workspace) throw Error("Note is archived or unavailable");
  const members = new Set(snapshot.data.task_cards.filter((c) => c.workspaceId === workspaceId).map((c) => c.taskId));
  for (const [legacyKey, note] of [...noteWindows]) {
    if (note.userId !== userId || !members.has(note.taskId)) continue;
    captureNote(legacyKey, note.window);
    const legacy = windowState.notes[legacyKey], target = `${userId}:${workspaceId}`;
    if (!windowState.workspaces[target] && legacy?.bounds) windowState.workspaces[target] = {
      ...legacy, autoSize: false, mode: "normal", scrollTop: 0, minimized: false,
    };
    note.window.close();
  }
  const key = `${userId}:${workspaceId}`, previous = workspaceWindows.get(key);
  if (previous && !previous.window.isDestroyed()) {
    if (previous.window.isMinimized()) previous.window.restore();
    previous.window.show(); previous.window.focus(); return;
  }
  const prior = windowState.workspaces[key], area = screen.getPrimaryDisplay().workArea;
  const bounds = fitted(prior?.bounds ?? { x: area.x + 50 + workspaceWindows.size * 28,
    y: area.y + 50 + workspaceWindows.size * 28, width: 440, height: 560 });
  windowState.workspaces[key] = { open: true, alwaysOnTop: false,
    autoSize: prior?.autoSize ?? !prior?.bounds,
    mode: prior?.mode ?? "normal", scrollTop: prior?.scrollTop ?? 0, minimized: restoring && (prior?.minimized ?? false), bounds };
  saveWindowState();
  const window = secureWindow({ title: `TIMOZA · ${workspace.name}`, ...bounds,
    minWidth: Math.min(320, bounds.width), minHeight: Math.min(260, bounds.height),
    maxWidth: 2400, maxHeight: 1800, resizable: true,
    frame: false,
    alwaysOnTop: windowState.workspaces[key].alwaysOnTop,
  }, "workspace");
  workspaceWindows.set(key, { window, userId, workspaceId });
  window.once("ready-to-show", () => {
    if (window.isDestroyed()) return;
    applyBounds(window, bounds);
    if (windowState.workspaces[key].minimized) window.minimize();
  });
  window.on("minimize", () => { windowState.workspaces[key].minimized = true; saveWindowState(); });
  window.on("restore", () => { windowState.workspaces[key].minimized = false; saveWindowState(); });
  window.on("page-title-updated", (event) => event.preventDefault());
  let timer: ReturnType<typeof setTimeout>;
  const persist = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { captureWorkspace(key, window); saveWindowState(); }, 250);
  };
  window.on("moved", persist); window.on("resized", persist);
  window.on("will-resize", () => { windowState.workspaces[key].autoSize = false; saveWindowState(); });
  window.on("close", () => {
    captureWorkspace(key, window);
    if (!quitting) windowState.workspaces[key].open = false;
    saveWindowState();
  });
  window.on("closed", () => { clearTimeout(timer); workspaceWindows.delete(key); });
  void window.loadFile(file(), { hash: `workspace=${workspaceId}` });
}
function openNote(userId: string, taskId: string) {
  const key = `${userId}:${taskId}`,
    previous = noteWindows.get(key);
  if (previous && !previous.window.isDestroyed()) {
    if (previous.window.isMinimized()) previous.window.restore();
    previous.window.show();
    previous.window.focus();
    return;
  }
  const snapshot = store.read(userId),
    task = snapshot.data.tasks.find((t) => t.id === taskId && !t.deletedAt);
  if (!task) throw Error("Task not found");
  const card = snapshot.data.task_cards.find((c) => c.taskId === taskId);
  if (card?.workspaceId && workspaceWindows.has(`${userId}:${card.workspaceId}`)) {
    openWorkspace(userId, card.workspaceId);
    return;
  }
  const prior = windowState.notes[key],
    legacy = windowState.legacyBounds[key],
    area = screen.getPrimaryDisplay().workArea,
    bounds = fitted(prior?.bounds ?? legacy ?? {
      x: area.x + 60 + noteWindows.size * 24,
      y: area.y + 60 + noteWindows.size * 24,
      width: Math.max(300, card?.layout.width ?? 320),
      height: Math.max(240, card?.layout.height ?? 280),
    });
  windowState.notes[key] = {
    open: shouldRestoreTask(task),
    alwaysOnTop: false,
    bounds,
  };
  saveWindowState();
  const window = secureWindow({
    title: `TIMOZA · ${task.title}`,
    ...bounds,
    minWidth: Math.min(260, bounds.width),
    minHeight: Math.min(200, bounds.height),
    maxWidth: 2400,
    maxHeight: 1800,
    resizable: true,
    alwaysOnTop: windowState.notes[key].alwaysOnTop,
    frame: false,
  }, "note");
  noteWindows.set(key, { window, userId, taskId });
  // Windows may adjust framed-window constructor dimensions for DPI borders.
  // Restore the saved outer bounds after the frame exists to prevent size drift.
  window.once("ready-to-show", () => {
    if (!window.isDestroyed()) applyBounds(window, bounds);
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  let timer: ReturnType<typeof setTimeout>;
  const persist = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (window.isDestroyed()) return;
      captureNote(key, window);
      saveWindowState();
    }, 250);
  };
  window.on("moved", persist);
  window.on("resized", persist);
  window.on("close", () => {
    captureNote(key, window);
    if (!quitting) windowState.notes[key].open = false;
    saveWindowState();
  });
  window.on("closed", () => {
    clearTimeout(timer);
    noteWindows.delete(key);
  });
  void window.loadFile(file(), { hash: `note=${taskId}` });
}
const testMode = process.env.TIMOZA_TEST === "1";
const startupArg = "--startup-sticky";
const startupSupported = process.platform === "win32" &&
  (testMode || (app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE));
const loginItem = { name: "com.timoza.app", path: process.execPath, args: [startupArg] };
let initialLaunch = process.argv.includes(startupArg) ? "sticky" :
  process.argv.includes("--hidden") ? "hidden" : "dashboard";
let desktopReady = false;
let pendingSticky = false;
const prefsFile = () => join(app.getPath("userData"), "widget.json");

function setStartup(enabled: boolean, explicit = false) {
  if (!startupSupported || testMode) return;
  const current = app.getLoginItemSettings(loginItem);
  if (!explicit && enabled && current.openAtLogin) return;
  const previous = current.launchItems.find(item => item.scope === "user" && item.name === loginItem.name);
  // Refresh a legacy command while preserving its Windows Startup Apps setting.
  app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled, enabled: explicit || previous?.enabled !== false });
  if (app.getLoginItemSettings(loginItem).openAtLogin !== enabled)
    throw Error("Windows could not update the TIMOZA startup entry.");
}

function startupEnabled() {
  return prefs.startup && (testMode || app.getLoginItemSettings(loginItem).launchItems.some(
    item => item.scope === "user" && item.name === loginItem.name && item.enabled,
  ));
}

if (testMode && process.env.TIMOZA_TEST_DATA)
  app.setPath("userData", process.env.TIMOZA_TEST_DATA);
const ownsInstance = (testMode && process.env.TIMOZA_TEST_SINGLE_INSTANCE !== "1") ||
  app.requestSingleInstanceLock();
if (!ownsInstance) app.quit();
function secureWindow(options: Electron.BrowserWindowConstructorOptions, role: "dashboard" | "note" | "workspace" = "dashboard", show = true) {
  const liveClock = role !== "dashboard";
  const w = new BrowserWindow({
    ...options,
    backgroundColor: "#12191b",
    show: false,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
      backgroundThrottling: !liveClock,
      additionalArguments: [`--timoza-window=${role}`],
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  if (liveClock) w.setMenu(null);
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  if (show) w.once("ready-to-show", () => w.show());
  return w;
}
function showDashboard(show = true) {
  if (!dashboard || dashboard.isDestroyed()) {
    dashboard = secureWindow({
      width: 1450,
      height: 950,
      minWidth: 800,
      minHeight: 600,
      title: "TIMOZA",
    }, "dashboard", show);
    void dashboard.loadFile(file());
    dashboard.on("close", (e) => {
      if (!quitting) {
        e.preventDefault();
        dashboard?.hide();
      }
    });
    dashboard.webContents.on("render-process-gone", () => activateAccount(null));
    dashboard.webContents.on("did-start-navigation", (_event, _url, inPlace, mainFrame) => {
      if (mainFrame && !inPlace) activateAccount(null);
    });
  }
  if (show) {
    if (dashboard.isMinimized()) dashboard.restore();
    dashboard.show();
    dashboard.focus();
  }
}
function showHistory(workspaceId: string | null = null) {
  showDashboard();
  dashboard!.setAlwaysOnTop(false);
  dashboard!.focus();
  dashboard!.webContents.send("history:opened", workspaceId);
}
function updateStartup(enabled: boolean) {
  const previous = prefs;
  setStartup(enabled, true);
  try {
    prefs = { ...prefs, startup: enabled };
    atomicReplace(prefsFile(), Buffer.from(JSON.stringify(prefs)));
  } catch (error) {
    prefs = previous;
    setStartup(previous.startup, true);
    throw error;
  }
  refreshTray();
  notifyChange();
}

function showStickyNote() {
  if (!activeUser) {
    pendingSticky = true;
    return;
  }
  pendingSticky = false;
  const windows = [...workspaceWindows.values(), ...noteWindows.values()]
    .filter(note => note.userId === activeUser && !note.window.isDestroyed());
  const existing = windows.find(note => note.window.isVisible() && !note.window.isMinimized()) ?? windows[0];
  if (existing) {
    const { window } = existing;
    const reveal = () => {
      if (window.isDestroyed()) return;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    };
    if (!window.isVisible() && window.webContents.isLoading()) window.once("ready-to-show", reveal);
    else reveal();
    return;
  }

  const uid = activeUser;
  const snapshot = store.read(uid);
  const available = snapshot.data.workspaces.filter(note => !note.layout.closed).reverse();
  const note = available.find(note => !!windowState.workspaces[uid + ":" + note.id]) ?? available[0];
  const id = note?.id ?? store.execute(uid, { type: "workspace", name: UNNAMED_NOTE }).data.workspaces.at(-1)!.id;
  openWorkspace(uid, id);
  if (!note) notifyChange();
}

function refreshTray() {
  const [show, exit] = trayWindowActions(showApplication, () => { quitting = true; app.quit(); });
  tray?.setContextMenu(Menu.buildFromTemplate([
    { label: "Show Sticky Note", click: showStickyNote },
    show,
    { type: "separator" },
    ...(startupSupported ? [{
      label: "Open Sticky Note when Windows starts", type: "checkbox" as const, checked: startupEnabled(),
      click: (item: Electron.MenuItem) => {
        try { updateStartup(item.checked); }
        catch { refreshTray(); dialog.showErrorBox("TIMOZA startup", "Windows could not save this startup preference."); }
      },
    }] : []),
    exit,
  ]));
}
function showApplication() {
  for (const note of [...workspaceWindows.values(), ...noteWindows.values()]) {
    if (note.userId !== activeUser || note.window.isDestroyed()) continue;
    if (note.window.isMinimized()) note.window.restore();
    note.window.show();
  }
  showDashboard();
}
function notifyChange() {
  for (const w of BrowserWindow.getAllWindows())
    w.webContents.send("data:changed");
}
function notifyClock() {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("clock:changed");
}
function activateAccount(uid: string | null) {
  if (activeUser === uid) return;
  // A stale renderer or saved UUID is never allowed to select the account.
  activeUser = null;
  for (const [key, note] of [...noteWindows]) {
    captureNote(key, note.window);
    note.window.destroy(); // Keep its open preference for this account's next login.
  }
  for (const [key, note] of [...workspaceWindows]) {
    captureWorkspace(key, note.window);
    note.window.destroy();
  }
  saveWindowState();
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("account:changed", null);
  if (!uid) return;
  const snapshot = store.read(uid); // Finish local initialization before restoring any notes.
  activeUser = uid;
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("account:changed", uid);
  for (const [key, state] of Object.entries(windowState.notes)) {
    if (!key.startsWith(`${uid}:`) || !state.open) continue;
    const taskId = key.slice(37), task = snapshot.data.tasks.find((t) => t.id === taskId);
    if (shouldRestoreTask(task)) openNote(uid, taskId);
    else state.open = false;
  }
  for (const [key, state] of Object.entries(windowState.workspaces)) {
    if (!key.startsWith(`${uid}:`) || !state.open) continue;
    const id = key.slice(37);
    const assigned = snapshot.data.task_cards.filter((c) => c.workspaceId === id);
    if (snapshot.data.workspaces.some((w) => w.id === id && !w.layout.closed) &&
      (!assigned.length || snapshot.data.tasks.some((t) => assigned.some((c) => c.taskId === t.id) && !t.deletedAt && !t.archived && t.status !== "cancelled"))) openWorkspace(uid, id, true);
    else state.open = false;
  }
  saveWindowState();
  if (workspaceWindows.size && dashboard) dashboard.hide();
  if (pendingSticky) showStickyNote();
}
function fitAllWindows() {
  for (const w of [...[...noteWindows.values()].map((n) => n.window), ...[...workspaceWindows.values()].map((n) => n.window)]) {
    if (!w || w.isDestroyed()) continue;
    const bounds = fitted(w.getNormalBounds());
    const minimum = [...workspaceWindows.values()].some((n) => n.window === w) ? [320, 260] : [260, 200];
    w.setMinimumSize(Math.min(minimum[0], bounds.width), Math.min(minimum[1], bounds.height));
    applyBounds(w, bounds);
  }
}
function trusted(event: Electron.IpcMainInvokeEvent) {
  const sender = event.senderFrame;
  const owner = BrowserWindow.fromWebContents(event.sender);
  if (
    !sender ||
    sender !== event.sender.mainFrame ||
    !owner ||
    ![
      dashboard,
      ...[...noteWindows.values()].map((n) => n.window),
      ...[...workspaceWindows.values()].map((n) => n.window),
    ].includes(owner) ||
    !sender.url.startsWith("file://") ||
    decodeURI(new URL(sender.url).pathname)
      .replaceAll("\\", "/")
      .toLowerCase() !== ("/" + file().replaceAll("\\", "/")).toLowerCase()
  )
    throw Error("Untrusted IPC sender");
}
function requireAccount(event: Electron.IpcMainInvokeEvent, rawUser: unknown) {
  trusted(event);
  const uid = z.uuid().parse(rawUser);
  checkNoteUser(event, uid);
  if (activeUser !== uid) throw Error("Inactive account");
  return uid;
}
function requireTask(event: Electron.IpcMainInvokeEvent, rawUser: unknown, rawTask: unknown) {
  const uid = requireAccount(event, rawUser), taskId = z.uuid().parse(rawTask);
  const bound = boundNote(event);
  if (bound && bound.taskId !== taskId) throw Error("Note window mismatch");
  const task = store.read(uid).data.tasks.find((t) => t.id === taskId && !t.deletedAt);
  if (!task) throw Error("Task not found");
  const workspace = boundWorkspace(event);
  if (workspace && !store.read(uid).data.task_cards.some((c) => c.taskId === taskId && c.workspaceId === workspace.workspaceId))
    throw Error("Task is outside this note");
  return { uid, taskId };
}
function requireWorkspace(event: Electron.IpcMainInvokeEvent, rawUser: unknown, rawWorkspace: unknown, opening = false) {
  const uid = requireAccount(event, rawUser), workspaceId = z.uuid().parse(rawWorkspace);
  const bound = boundWorkspace(event);
  if (bound && !opening && bound.workspaceId !== workspaceId) throw Error("Note window mismatch");
  if (!store.read(uid).data.workspaces.some((w) => w.id === workspaceId)) throw Error("Note not found");
  return { uid, workspaceId };
}
function runMaintenance() {
  if (!activeUser) return;
  try {
    const before = store.read(activeUser);
    if (before.data.tasks.some((t) => needsExpiryCompletion(t, before.data.task_events, Date.now()))) {
      store.execute(activeUser, { type: "expireTasks", now: new Date(Date.now()).toISOString() });
      notifyChange();
    }
    const s = store.execute(activeUser, { type: "maintain" });
    if (s.data.user_settings[0].notifications && Notification.isSupported()) {
      for (const r of dueReminders(s)) {
        const task = s.data.tasks.find((t) => t.id === r.taskId)!;
        const n = new Notification({
          title:
            r.kind === "overdue"
              ? "TIMOZA · Deadline passed"
              : "TIMOZA · Coming up",
          body: task.title,
          silent: !s.data.user_settings[0].sound,
          timeoutType: "default",
        });
        n.on("click", () => showDashboard());
        n.show();
        store.execute(activeUser, {
          type: "reminder",
          id: r.id,
          action: "deliver",
        });
      }
    }
    notifyChange();
  } catch (e) {
    console.error("Reminder maintenance failed", e);
  }
}
app.whenReady().then(async () => {
  if (!ownsInstance) return;
  app.setAboutPanelOptions({ applicationName: "TIMOZA", applicationVersion: PRODUCT_VERSION_LABEL, version: app.getVersion() });
  ipcMain.handle("window:control", (event, rawAction) => {
    trusted(event);
    const action = z.enum(["minimize", "hide"]).parse(rawAction);
    const window = BrowserWindow.fromWebContents(event.sender)!;
    if (action === "minimize") window.minimize();
    else window.hide();
  });
  updates = new UpdateManager(app.getVersion(), join(app.getPath('userData'), 'updates'));
  if (!testMode && app.isPackaged && updates.configured) {
    setTimeout(() => void updates.check().catch(() => {}), 30000).unref();
    setInterval(() => void updates.check().catch(() => {}), 24 * 60 * 60 * 1000).unref();
  }
  ipcMain.handle('updates:action', async (event, rawAction) => {
    trusted(event);
    if (event.sender !== dashboard?.webContents) throw Error('Updates require the dashboard');
    const action = z.enum(['status','check','download','install']).parse(rawAction);
    if (action === 'check') return updates.check();
    if (action === 'download') return updates.download();
    if (action === 'install') {
      if (testMode || !app.isPackaged) throw Error('Installation is disabled in development and test mode');
      const installer = await updates.installer();
      const result = await dialog.showMessageBox(dashboard!, { type: 'question', title: 'Install TIMOZA update?', message: 'Quit TIMOZA and open the verified installer?', detail: 'Your local tasks and settings will be preserved. Save other work before continuing. Installation starts only after this confirmation.', buttons: ['Cancel','Quit and install'], defaultId: 0, cancelId: 0 });
      if (result.response === 1) {
        // Recheck after the owner responds, and close the SQLite store before spawning.
        const checked = await updates.installer();
        if (checked !== installer) throw Error('Installer changed');
        app.once('will-quit', () => { const child = spawn(checked, [], { detached: true, stdio: 'ignore', windowsHide: false }); child.on('error', () => {}); child.unref(); });
        quitting = true; app.quit();
      }
    }
    return updates.state;
  });
  app.setAppUserModelId("com.timoza.app");
  store = new SqliteStore(
    join(app.getPath("userData"), "timoza.sqlite"),
    __dirname,
  );
  await store.open();
  windowState = new WindowStateStore(
    join(app.getPath("userData"), "native-windows.json"),
    join(app.getPath("userData"), "note-windows.json"),
  );
  const pf = prefsFile();
  if (existsSync(pf)) {
    try {
      prefs = settingsSchema.shape.widget.parse(
        JSON.parse(readFileSync(pf, "utf8")),
      );
    } catch {}
  }
  if (initialLaunch === "sticky" && !prefs.startup) {
    app.quit();
    return;
  }
  try { setStartup(prefs.startup); }
  catch { console.error("TIMOZA could not register Windows login startup."); }
  session.defaultSession.setPermissionRequestHandler(
    (_wc, permission, callback) => callback(permission === "notifications"),
  );
  ipcMain.handle("account:current", (event) => {
    trusted(event);
    return activeUser;
  });
  ipcMain.handle("account:initialize", (event, userId) => {
    trusted(event);
    if (event.sender !== dashboard?.webContents) throw Error("Dashboard account initialization required");
    activateAccount(z.uuid().nullable().parse(userId));
  });
  ipcMain.handle("data:read", (event, userId) => {
    return store.read(requireAccount(event, userId));
  });
  ipcMain.handle("history:open", (event, rawUser, rawWorkspace) => {
    const uid = requireAccount(event, rawUser);
    let id: string | null = null;
    if (rawWorkspace !== undefined) {
      const checked = requireWorkspace(event, uid, rawWorkspace);
      const bound = boundWorkspace(event);
      if (bound && bound.workspaceId !== checked.workspaceId) throw Error("Note window mismatch");
      const legacy = boundNote(event);
      if (legacy && !store.read(uid).data.task_cards.some((c) => c.taskId === legacy.taskId && c.workspaceId === checked.workspaceId))
        throw Error("Task is outside this note");
      id = checked.workspaceId;
    } else if (boundWorkspace(event)) throw Error("A note must identify its own workspace");
    else if (boundNote(event)) {
      const taskId = boundNote(event)!.taskId;
      const next = store.execute(uid, { type: "restoreTask", id: taskId });
      id = next.data.task_cards.find((c) => c.taskId === taskId)!.workspaceId;
      notifyChange();
    }
    showHistory(id);
  });
  ipcMain.handle("task:show", (event, rawUser, rawTask) => {
    const { uid, taskId } = requireTask(event, rawUser, rawTask);
    const next = store.execute(uid, { type: "restoreTask", id: taskId });
    const id = next.data.task_cards.find((c) => c.taskId === taskId)!.workspaceId!;
    openWorkspace(uid, id);
    dashboard?.hide();
    notifyChange();
    return id;
  });
  ipcMain.handle("workspace:fit", (event, rawUser, rawWorkspace, rawHeight) => {
    const { uid, workspaceId } = requireWorkspace(event, rawUser, rawWorkspace);
    if (!boundWorkspace(event)) throw Error("Content sizing requires its own note window");
    const height = z.number().int().min(0).max(10000000).parse(rawHeight);
    const key = `${uid}:${workspaceId}`, state = windowState.workspaces[key], note = workspaceWindows.get(key);
    if (!state?.autoSize || !note) return;
    const bounds = note.window.getNormalBounds(), area = screen.getDisplayMatching(bounds).workArea;
    const nextHeight = Math.min(area.height, Math.max(260, Math.min(height, Math.floor(area.height * .85))));
    if (bounds.height !== nextHeight) applyBounds(note.window, { ...bounds, height: nextHeight });
  });
  ipcMain.handle("data:execute", (event, userId, rawCommand) => {
    const uid = requireAccount(event, userId);
    if (!rawCommand || JSON.stringify(rawCommand).length > 30 * 1024 * 1024)
      throw Error("IPC payload too large");
    const command = validateCommand(rawCommand), bound = boundWorkspace(event);
    if (command.type === "expireTasks" && event.sender !== dashboard?.webContents) throw Error("Expiry requires the account controller");
    if (bound) assertWorkspaceCommand(store.read(uid), bound.workspaceId, command);
    const next = store.execute(uid, command);
    if (command.type === "taskCard") {
      const card = next.data.task_cards.find(
          (c) => c.taskId === command.taskId,
        ),
        note = noteWindows.get(`${uid}:${command.taskId}`);
      if (card && note) {
        if (command.alwaysOnTop !== undefined) {
          note.window.setAlwaysOnTop(false);
          windowState.notes[`${uid}:${command.taskId}`].alwaysOnTop = false;
          saveWindowState();
        }
        if (
          command.layout?.mode ||
          command.layout?.width ||
          command.layout?.height
        )
          applyBounds(note.window, {
            ...note.window.getNormalBounds(),
            width: Math.max(260, card.layout.width),
            height: Math.max(200, card.layout.height),
          });
      }
    }
    for (const note of [...noteWindows.values()]) {
      if (note.userId !== uid) continue;
      const task = next.data.tasks.find((t) => t.id === note.taskId);
      if (!shouldRestoreTask(task)) note.window.close();
      else note.window.setTitle(`TIMOZA · ${task!.title}`);
    }
    for (const note of [...workspaceWindows.values()]) {
      if (note.userId !== uid) continue;
      const workspace = next.data.workspaces.find((w) => w.id === note.workspaceId);
      const ids = new Set(next.data.task_cards.filter((c) => c.workspaceId === note.workspaceId).map((c) => c.taskId));
      const emptyAfterWork = ids.size > 0 && !next.data.tasks.some((t) => ids.has(t.id) && !t.deletedAt && !t.archived && t.status !== "cancelled");
      if (!workspace || workspace.layout.closed || emptyAfterWork) note.window.close();
      else note.window.setTitle(`TIMOZA · ${workspace.name}`);
    }
    notifyChange();
    return next;
  });
  ipcMain.handle(
    "note:action",
    (event, rawAction, rawUser, rawTask, rawTop) => {
      const { uid, taskId } = requireTask(event, rawUser, rawTask);
      const action = z.enum(["open", "close", "topmost"]).parse(rawAction);
      const note = noteWindows.get(`${uid}:${taskId}`);
      if (action === "open") openNote(uid, taskId);
      else if (action === "close") note?.window.close();
      else {
        const top = z.boolean().parse(rawTop);
        if (!note) throw Error("Note is not open");
        void top; // Accept the legacy boolean without re-enabling topmost behaviour.
        note.window.setAlwaysOnTop(false);
        windowState.notes[`${uid}:${taskId}`].alwaysOnTop = false;
        saveWindowState();
        notifyChange();
      }
    },
  );
  ipcMain.handle("note:state", (event, rawUser, rawTask) => {
    const { uid, taskId } = requireTask(event, rawUser, rawTask);
    const note = noteWindows.get(`${uid}:${taskId}`);
    if (!note) throw Error("Note is not open");
    return { alwaysOnTop: note.window.isAlwaysOnTop() };
  });
  ipcMain.handle("workspace:window", (event, rawAction, rawUser, rawWorkspace) => {
    const action = z.enum(["open", "close", "minimize"]).parse(rawAction);
    const { uid, workspaceId } = requireWorkspace(event, rawUser, rawWorkspace, action === "open");
    const note = workspaceWindows.get(`${uid}:${workspaceId}`);
    if (action === "open") openWorkspace(uid, workspaceId);
    else if (action === "close") note?.window.close();
    else note?.window.minimize();
  });
  ipcMain.handle("workspace:preferences", (event, rawUser, rawWorkspace, rawPatch) => {
    const { uid, workspaceId } = requireWorkspace(event, rawUser, rawWorkspace);
    const key = `${uid}:${workspaceId}`, note = workspaceWindows.get(key), state = windowState.workspaces[key];
    if (!note || !state) throw Error("Note window is not open");
    const patch = workspacePreferenceSchema.partial().strict().parse(rawPatch ?? {});
    Object.assign(state, patch);
    state.alwaysOnTop = false;
    note.window.setAlwaysOnTop(false);
    if (patch.mode) { state.autoSize = false; applyBounds(note.window, { ...note.window.getNormalBounds(),
      width: patch.mode === "compact" ? 340 : patch.mode === "expanded" ? 620 : 440,
      height: patch.mode === "compact" ? 380 : patch.mode === "expanded" ? 720 : 560 }); }
    saveWindowState();
    return workspacePreferenceSchema.parse(state);
  });
  ipcMain.handle("widget:action", (event, action) => {
    trusted(event);
    if (action !== "dashboard") throw Error("This desktop widget action is no longer available");
    showApplication();
  });
  ipcMain.handle("startup:preference", (event, enabled) => {
    trusted(event);
    if (event.sender !== dashboard?.webContents) throw Error("Dashboard startup preference required");
    if (!startupSupported) return null;
    if (enabled !== undefined) updateStartup(z.boolean().parse(enabled));
    return startupEnabled();
  });
  tray = new Tray(
    nativeImage
      .createFromPath(join(__dirname, "renderer", "icon-192.png"))
      .resize({ width: 20, height: 20 }),
  );
  tray.setToolTip("TIMOZA · Keep your time visible");
  refreshTray();
  tray.on("double-click", showApplication);
  // Initialize the account and SQLite session in the hidden renderer before showing a note.
  desktopReady = true;
  pendingSticky = initialLaunch === "sticky";
  showDashboard(initialLaunch === "dashboard");
  setInterval(runMaintenance, 15000).unref();
  powerMonitor.on("resume", () => { notifyClock(); fitAllWindows(); runMaintenance(); });
  screen.on("display-added", fitAllWindows);
  screen.on("display-removed", fitAllWindows);
  screen.on("display-metrics-changed", fitAllWindows);
  runMaintenance();
});
app.on("second-instance", (_event, argv) => {
  const sticky = argv.includes(startupArg);
  if (!desktopReady) {
    initialLaunch = sticky ? "sticky" : "dashboard";
    return;
  }
  if (sticky) {
    if (prefs.startup) showStickyNote();
  } else showDashboard();
});
app.on("activate", () => showDashboard());
app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  quitting = true;
  for (const [key, note] of noteWindows) captureNote(key, note.window);
  for (const [key, note] of workspaceWindows) captureWorkspace(key, note.window);
  if (windowState) saveWindowState();
  tray?.destroy();
});
app.on("will-quit", () => store?.close());
