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
} from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { SqliteStore } from "./sqlite";
let dashboard: BrowserWindow | null = null,
  widget: BrowserWindow | null = null,
  tray: Tray | null = null,
  quitting = false,
  store: SqliteStore,
  activeUser: string | null = null;
let prefs: Settings["widget"] = {
  expanded: false,
  alwaysOnTop: true,
  opacity: 1,
  startup: false,
};
const file = () => join(__dirname, "renderer", "index.html");
const noteWindows = new Map<
  string,
  { window: BrowserWindow; userId: string; taskId: string }
>();
const nativeBoundsSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().min(260).max(2400),
  height: z.number().int().min(200).max(1800),
});
let noteBounds: Record<string, z.infer<typeof nativeBoundsSchema>> = {};
function boundNote(event: Electron.IpcMainInvokeEvent) {
  return [...noteWindows.values()].find(
    (n) => n.window.webContents === event.sender,
  );
}
function checkNoteUser(event: Electron.IpcMainInvokeEvent, userId: string) {
  const note = boundNote(event);
  if (note && note.userId !== userId) throw Error("Note account mismatch");
}
function openNote(userId: string, taskId: string) {
  const key = `${userId}:${taskId}`,
    previous = noteWindows.get(key);
  if (previous && !previous.window.isDestroyed()) {
    previous.window.show();
    previous.window.focus();
    return;
  }
  const snapshot = store.read(userId),
    task = snapshot.data.tasks.find((t) => t.id === taskId && !t.deletedAt);
  if (!task) throw Error("Task not found");
  const card = snapshot.data.task_cards.find((c) => c.taskId === taskId);
  const bounds = noteBounds[key],
    area = screen.getPrimaryDisplay().workArea;
  const reachable =
    bounds &&
    screen
      .getAllDisplays()
      .some(
        (d) =>
          bounds.x >= d.workArea.x &&
          bounds.x < d.workArea.x + d.workArea.width - 80 &&
          bounds.y >= d.workArea.y &&
          bounds.y < d.workArea.y + d.workArea.height - 60,
      );
  const window = secureWindow({
    title: `TIMOZA · ${task.title}`,
    width: bounds?.width ?? Math.max(300, card?.layout.width ?? 320),
    height: bounds?.height ?? Math.max(240, card?.layout.height ?? 280),
    x: reachable ? bounds.x : area.x + 60 + noteWindows.size * 24,
    y: reachable ? bounds.y : area.y + 60 + noteWindows.size * 24,
    minWidth: 260,
    minHeight: 200,
    maxWidth: 2400,
    maxHeight: 1800,
    resizable: true,
    alwaysOnTop: card?.alwaysOnTop ?? false,
  });
  noteWindows.set(key, { window, userId, taskId });
  // Windows may adjust framed-window constructor dimensions for DPI borders.
  // Restore the saved outer bounds after the frame exists to prevent size drift.
  window.once("ready-to-show", () => {
    if (bounds && !window.isDestroyed())
      window.setBounds({
        width: bounds.width,
        height: bounds.height,
        ...(reachable ? { x: bounds.x, y: bounds.y } : {}),
      });
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  let timer: ReturnType<typeof setTimeout>;
  const persist = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (window.isDestroyed()) return;
      noteBounds[key] = nativeBoundsSchema.parse(window.getBounds());
      writeFileSync(
        join(app.getPath("userData"), "note-windows.json"),
        JSON.stringify(noteBounds),
        { mode: 0o600 },
      );
    }, 250);
  };
  window.on("moved", persist);
  window.on("resized", persist);
  window.on("close", () => {
    noteBounds[key] = nativeBoundsSchema.parse(window.getBounds());
    writeFileSync(
      join(app.getPath("userData"), "note-windows.json"),
      JSON.stringify(noteBounds),
      { mode: 0o600 },
    );
  });
  window.on("closed", () => {
    clearTimeout(timer);
    noteWindows.delete(key);
  });
  void window.loadFile(file(), { hash: `note=${taskId}` });
}
const testMode = process.env.TIMOZA_TEST === "1";
function setStartup(enabled: boolean) {
  if (testMode) return;
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
    args: app.isPackaged ? ["--hidden"] : [app.getAppPath(), "--hidden"],
  });
}
if (testMode && process.env.TIMOZA_TEST_DATA)
  app.setPath("userData", process.env.TIMOZA_TEST_DATA);
if (!testMode && !app.requestSingleInstanceLock()) app.quit();
function secureWindow(options: Electron.BrowserWindowConstructorOptions) {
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
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.once("ready-to-show", () => w.show());
  return w;
}
function showDashboard() {
  if (!dashboard || dashboard.isDestroyed()) {
    dashboard = secureWindow({
      width: 1450,
      height: 950,
      minWidth: 800,
      minHeight: 600,
      title: "TIMOZA",
    });
    void dashboard.loadFile(file());
    dashboard.on("close", (e) => {
      if (!quitting) {
        e.preventDefault();
        dashboard?.hide();
      }
    });
  }
  dashboard.show();
  dashboard.focus();
}
function showWidget() {
  if (!widget || widget.isDestroyed()) {
    const area = screen.getPrimaryDisplay().workArea;
    const x = prefs.x ?? area.x + area.width - 380;
    const y = prefs.y ?? area.y + 80;
    const visible = screen
      .getAllDisplays()
      .some(
        (d) =>
          x >= d.workArea.x &&
          x < d.workArea.x + d.workArea.width - 50 &&
          y >= d.workArea.y &&
          y < d.workArea.y + d.workArea.height - 50,
      );
    widget = secureWindow({
      width: 360,
      height: prefs.expanded ? 620 : 360,
      minWidth: 320,
      minHeight: 260,
      maxWidth: 700,
      maxHeight: 1000,
      x: visible ? x : area.x + 40,
      y: visible ? y : area.y + 40,
      frame: false,
      resizable: true,
      alwaysOnTop: prefs.alwaysOnTop,
      skipTaskbar: true,
      title: "TIMOZA Mini",
    });
    widget.setOpacity(prefs.opacity);
    void widget.loadFile(file(), { hash: "widget" });
    widget.on("close", (e) => {
      if (!quitting) {
        e.preventDefault();
        widget?.hide();
      }
    });
    widget.on("moved", () => {
      if (widget) {
        const [x, y] = widget.getPosition();
        prefs = { ...prefs, x, y };
        persistPrefs();
      }
    });
  }
  widget.show();
}
function persistPrefs() {
  writeFileSync(
    join(app.getPath("userData"), "widget.json"),
    JSON.stringify(prefs),
  );
}
function notifyChange() {
  for (const w of BrowserWindow.getAllWindows())
    w.webContents.send("data:changed");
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
      widget,
      ...[...noteWindows.values()].map((n) => n.window),
    ].includes(owner) ||
    !sender.url.startsWith("file://") ||
    decodeURI(new URL(sender.url).pathname)
      .replaceAll("\\", "/")
      .toLowerCase() !== ("/" + file().replaceAll("\\", "/")).toLowerCase()
  )
    throw Error("Untrusted IPC sender");
}
function runMaintenance() {
  if (!activeUser) return;
  try {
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
        n.on("click", showDashboard);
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
  app.setAppUserModelId("com.timoza.app");
  store = new SqliteStore(
    join(app.getPath("userData"), "timoza.sqlite"),
    __dirname,
  );
  await store.open();
  const pf = join(app.getPath("userData"), "widget.json");
  if (existsSync(pf)) {
    try {
      prefs = settingsSchema.shape.widget.parse(
        JSON.parse(readFileSync(pf, "utf8")),
      );
    } catch {}
  }
  session.defaultSession.setPermissionRequestHandler(
    (_wc, permission, callback) => callback(permission === "notifications"),
  );
  try {
    const path = join(app.getPath("userData"), "note-windows.json");
    if (existsSync(path))
      noteBounds = z
        .record(z.string(), nativeBoundsSchema)
        .parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    /* Ignore invalid window geometry; no task data is affected. */
  }
  ipcMain.handle("data:read", (event, userId) => {
    trusted(event);
    const uid = z.uuid().parse(userId);
    checkNoteUser(event, uid);
    if (!boundNote(event) && activeUser !== uid)
      for (const n of [...noteWindows.values()])
        if (n.userId !== uid) n.window.destroy();
    activeUser = uid;
    writeFileSync(
      join(app.getPath("userData"), "active-user.json"),
      JSON.stringify(activeUser),
    );
    return store.read(activeUser);
  });
  ipcMain.handle("data:execute", (event, userId, command) => {
    trusted(event);
    const uid = z.uuid().parse(userId);
    checkNoteUser(event, uid);
    if (JSON.stringify(command).length > 30 * 1024 * 1024)
      throw Error("IPC payload too large");
    const next = store.execute(uid, command);
    if (command.type === "taskCard") {
      const card = next.data.task_cards.find(
          (c) => c.taskId === command.taskId,
        ),
        note = noteWindows.get(`${uid}:${command.taskId}`);
      if (card && note) {
        note.window.setAlwaysOnTop(card.alwaysOnTop);
        if (
          command.layout?.mode ||
          command.layout?.width ||
          command.layout?.height
        )
          note.window.setSize(
            Math.max(260, card.layout.width),
            Math.max(200, card.layout.height),
          );
      }
    }
    notifyChange();
    return next;
  });
  ipcMain.handle(
    "note:action",
    (event, rawAction, rawUser, rawTask, rawTop) => {
      trusted(event);
      const action = z.enum(["open", "close", "topmost"]).parse(rawAction),
        uid = z.uuid().parse(rawUser),
        taskId = z.uuid().parse(rawTask);
      checkNoteUser(event, uid);
      if (uid !== activeUser) throw Error("Inactive account");
      const bound = boundNote(event);
      if (bound && bound.taskId !== taskId) throw Error("Note window mismatch");
      if (
        !store.read(uid).data.tasks.some((t) => t.id === taskId && !t.deletedAt)
      )
        throw Error("Task not found");
      const note = noteWindows.get(`${uid}:${taskId}`);
      if (action === "open") openNote(uid, taskId);
      else if (action === "close") note?.window.close();
      else note?.window.setAlwaysOnTop(z.boolean().parse(rawTop));
    },
  );
  ipcMain.handle("widget:action", (event, action) => {
    trusted(event);
    switch (
      z.enum(["show", "hide", "dashboard", "toggle", "quit"]).parse(action)
    ) {
      case "show":
        showWidget();
        break;
      case "hide":
        widget?.hide();
        break;
      case "dashboard":
        showDashboard();
        break;
      case "toggle":
        widget?.isVisible() ? widget.hide() : showWidget();
        break;
      case "quit":
        quitting = true;
        app.quit();
    }
  });
  ipcMain.handle("widget:preferences", (event, patch) => {
    trusted(event);
    const priorStartup = prefs.startup;
    prefs = settingsSchema.shape.widget.parse(patch);
    persistPrefs();
    widget?.setAlwaysOnTop(prefs.alwaysOnTop);
    widget?.setOpacity(prefs.opacity);
    widget?.setSize(360, prefs.expanded ? 620 : 360);
    if (priorStartup !== prefs.startup) setStartup(prefs.startup);
  });
  tray = new Tray(
    nativeImage
      .createFromPath(join(__dirname, "renderer", "icon-192.png"))
      .resize({ width: 20, height: 20 }),
  );
  tray.setToolTip("TIMOZA · Keep your time visible");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open TIMOZA", click: showDashboard },
      { label: "Show floating widget", click: showWidget },
      { label: "Hide widget", click: () => widget?.hide() },
      { type: "separator" },
      {
        label: "Launch at startup",
        type: "checkbox",
        checked: prefs.startup,
        click: (item) => {
          prefs.startup = item.checked;
          persistPrefs();
          setStartup(item.checked);
          if (activeUser) {
            store.execute(activeUser, {
              type: "settings",
              patch: {
                widget: {
                  ...store.read(activeUser).data.user_settings[0].widget,
                  startup: item.checked,
                },
              },
            });
            notifyChange();
          }
        },
      },
      {
        label: "Quit TIMOZA",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on("double-click", showDashboard);
  const af = join(app.getPath("userData"), "active-user.json");
  if (existsSync(af)) {
    try {
      activeUser = z.uuid().parse(JSON.parse(readFileSync(af, "utf8")));
    } catch {}
  }
  if (!process.argv.includes("--hidden")) showDashboard();
  showWidget();
  setInterval(runMaintenance, 15000).unref();
  powerMonitor.on("resume", runMaintenance);
  runMaintenance();
});
app.on("second-instance", showDashboard);
app.on("activate", showDashboard);
app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  quitting = true;
  store?.close();
  tray?.destroy();
});
