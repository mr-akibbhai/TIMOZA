import Dexie, { type Table } from "dexie";
import {
  applyCommand,
  emptySnapshot,
  validateCommand,
  normalizeSnapshot,
} from "@timoza/core";
import type { Repository, Snapshot, Command } from "@timoza/types";
export class BrowserRepository implements Repository {
  readonly db: Dexie;
  readonly snapshots: Table<Snapshot, string>;
  private channel: BroadcastChannel | null;
  constructor(
    readonly userId: string,
    name = "timoza-local-v1",
  ) {
    this.db = new Dexie(name);
    this.db.version(1).stores({ snapshots: "userId" });
    this.snapshots = this.db.table("snapshots");
    this.channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(name)
        : null;
  }
  async read() {
    return this.db.transaction("rw", this.snapshots, async () => {
      let s = await this.snapshots.get(this.userId);
      if (!s) {
        s = emptySnapshot(this.userId);
        await this.snapshots.put(s);
      }
      return normalizeSnapshot(s);
    });
  }
  async execute(command: Command) {
    const result = await this.db.transaction("rw", this.snapshots, async () => {
      const current =
        (await this.snapshots.get(this.userId)) ?? emptySnapshot(this.userId);
      const next = applyCommand(current, validateCommand(command));
      await this.snapshots.put(next);
      return next;
    });
    this.channel?.postMessage({ userId: this.userId });
    return result;
  }
  subscribe(fn: () => void) {
    const listener = (e: MessageEvent) => {
      if (e.data?.userId === this.userId) fn();
    };
    this.channel?.addEventListener("message", listener);
    return () => this.channel?.removeEventListener("message", listener);
  }
  close() {
    this.channel?.close();
    this.db.close();
  }
}
export class DesktopRepository implements Repository {
  constructor(readonly userId: string) {}
  read() {
    return window.timoza!.read(this.userId);
  }
  execute(command: Command) {
    return window.timoza!.execute(this.userId, command);
  }
  subscribe(fn: () => void) {
    return window.timoza!.onChange(fn);
  }
}
export function createRepository(userId: string): Repository {
  return window.timoza
    ? new DesktopRepository(userId)
    : new BrowserRepository(userId);
}
