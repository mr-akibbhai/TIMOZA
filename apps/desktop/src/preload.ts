import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld(
  "timoza",
  Object.freeze({
    read: (userId: string) => ipcRenderer.invoke("data:read", userId),
    execute: (userId: string, command: unknown) =>
      ipcRenderer.invoke("data:execute", userId, command),
    widget: (action: string) => ipcRenderer.invoke("widget:action", action),
    preferences: (patch: unknown) =>
      ipcRenderer.invoke("widget:preferences", patch),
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
