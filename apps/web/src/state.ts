import { create } from "zustand";
import { v4 } from "uuid";
export type Page =
  | "desk"
  | "dashboard"
  | "tasks"
  | "calendar"
  | "countdown"
  | "widget"
  | "history"
  | "analytics"
  | "notifications"
  | "sync"
  | "settings";
export const navigation = [
  "desk",
  "dashboard",
  "tasks",
  "calendar",
  "countdown",
  "widget",
  "history",
  "analytics",
  "notifications",
  "sync",
  "settings",
] as const;
export const useUI = create<{
  page: Page;
  search: string;
  sidebar: boolean;
  toast: string | null;
  setPage: (p: Page) => void;
  setSearch: (s: string) => void;
  setSidebar: (v: boolean) => void;
  notify: (s: string) => void;
}>((set) => ({
  page: "desk",
  search: "",
  sidebar: false,
  toast: null,
  setPage: (page) => {
    set({ page, sidebar: false });
    if (!window.timoza || window.timoza.role === "dashboard")
      history.replaceState(null, "", `#${page}`);
  },
  setSearch: (search) => set({ search }),
  setSidebar: (sidebar) => set({ sidebar }),
  notify: (toast) => {
    set({ toast });
    setTimeout(() => set({ toast: null }), 5000);
  },
}));
export function localUser() {
  let id = localStorage.getItem("timoza-local-id");
  if (!id) {
    id = v4();
    localStorage.setItem("timoza-local-id", id);
  }
  return id;
}
