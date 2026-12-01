import { createContext, useContext } from "react";
import type {
  Command,
  Repository,
  Snapshot,
  Task,
  Settings,
} from "@timoza/types";
export interface AppContextValue {
  snapshot: Snapshot;
  repository: Repository;
  now: number;
  settings: Settings;
  execute: (c: Command) => Promise<void>;
  edit: (task?: Task, date?: string, workspaceId?: string | null, focus?: "deadline" | "description") => void;
  createNote: (name?: string) => Promise<string>;
  openHistory: (workspaceId?: string) => void;
  confirm: (title: string, body: string, action: () => Promise<void>) => void;
  sync: () => Promise<void>;
  syncing: boolean;
  syncError: string | null;
  online: boolean;
  openAuth: () => void;
  email: string | null;
  emailVerified: boolean;
  signOut: () => Promise<void>;
}
export const AppContext = createContext<AppContextValue>(null!);
export const useApp = () => useContext(AppContext);
