import { contextBridge, ipcRenderer } from "electron";
const requestedRole = process.argv.find((arg) => arg.startsWith("--timoza-window="))?.split("=")[1];
const role = requestedRole === "note" || requestedRole === "widget" || requestedRole === "workspace" ? requestedRole : "dashboard";
contextBridge.exposeInMainWorld(
  "timoza",
  Object.freeze({
    role,
    windowControl: (action: string) => ipcRenderer.invoke("window:control", action),
    history: (userId: string, workspaceId?: string) => ipcRenderer.invoke("history:open", userId, workspaceId),
    onHistoryOpened: (fn: (workspaceId: string | null) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, workspaceId: string | null) => fn(workspaceId);
      ipcRenderer.on("history:opened", listener);
      return () => ipcRenderer.removeListener("history:opened", listener);
    },
    showTask: (userId: string, taskId: string) => ipcRenderer.invoke("task:show", userId, taskId),
    fitWorkspace: (userId: string, workspaceId: string, height: number) => ipcRenderer.invoke("workspace:fit", userId, workspaceId, height),
    update: (action: string) => ipcRenderer.invoke('updates:action', action),
    workspaceWindow: (action: string, userId: string, workspaceId: string) =>
      ipcRenderer.invoke("workspace:window", action, userId, workspaceId),
    workspacePreferences: (userId: string, workspaceId: string, patch: unknown) =>
      ipcRenderer.invoke("workspace:preferences", userId, workspaceId, patch),
    initializeAccount: (userId: string | null) => ipcRenderer.invoke("account:initialize", userId),
    currentAccount: () => ipcRenderer.invoke("account:current"),
    onAccountChanged: (fn: (userId: string | null) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, userId: string | null) => fn(userId);
      ipcRenderer.on("account:changed", listener);
      return () => ipcRenderer.removeListener("account:changed", listener);
    },
    onClockChanged: (fn: () => void) => {
      const listener = () => fn();
      ipcRenderer.on("clock:changed", listener);
      return () => ipcRenderer.removeListener("clock:changed", listener);
    },
    noteState: (userId: string, taskId: string) => ipcRenderer.invoke("note:state", userId, taskId),
    read: (userId: string) => ipcRenderer.invoke("data:read", userId),
    execute: (userId: string, command: unknown) =>
      ipcRenderer.invoke("data:execute", userId, command),
    widget: (action: string) => ipcRenderer.invoke("widget:action", action),
    startupPreference: (enabled?: boolean) => ipcRenderer.invoke("startup:preference", enabled),
    note: (
      action: string,
      userId: string,
      taskId: string,
      alwaysOnTop?: boolean,
    ) => ipcRenderer.invoke("note:action", action, userId, taskId, alwaysOnTop),
    onChange: (fn: () => void) => {
      const listener = () => fn();
      ipcRenderer.on("data:changed", listener);
      return () => ipcRenderer.removeListener("data:changed", listener);
    },
  }),
);
