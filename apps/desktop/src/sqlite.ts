import type { Database } from "sql.js";
import { createRequire } from "node:module";
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { atomicReplace } from "./atomic-file";
import {
  emptySnapshot,
  applyCommand,
  validateCommand,
  normalizeSnapshot,
} from "@timoza/core";
import type { Snapshot, Command } from "@timoza/types";
export class SqliteStore {
  private db!: Database;
  constructor(
    readonly file: string,
    readonly resources: string,
    private readonly saveFile: (file: string, bytes: Uint8Array) => void = atomicReplace,
  ) {}
  async open() {
    const require = createRequire(join(this.resources, "main.cjs"));
    const init = require(join(this.resources, "sql-wasm.cjs"));
    const SQL = await init({
      locateFile: () => join(this.resources, "sql-wasm.wasm"),
    });
    this.db = new SQL.Database(
      existsSync(this.file) ? readFileSync(this.file) : undefined,
    );
    this.db.run(
      "PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS workspaces (user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL);",
    );
  }
  read(userId: string): Snapshot {
    const stmt = this.db.prepare(
      "SELECT payload FROM workspaces WHERE user_id=?",
    );
    stmt.bind([userId]);
    try {
      if (stmt.step())
        return normalizeSnapshot(
          JSON.parse(stmt.getAsObject().payload as string),
        );
    } finally {
      stmt.free();
    }
    const s = emptySnapshot(userId);
    this.persist(s);
    return s;
  }
  execute(userId: string, c: Command) {
    const s = applyCommand(this.read(userId), validateCommand(c));
    this.persist(s);
    return s;
  }
  private persist(s: Snapshot) {
    const prior = this.db.prepare("SELECT revision,payload FROM workspaces WHERE user_id=?");
    prior.bind([s.userId]);
    let previous: { revision: number; payload: string } | undefined;
    try {
      if (prior.step()) {
        const row = prior.getAsObject();
        previous = { revision: row.revision as number, payload: row.payload as string };
      }
    } finally { prior.free(); }
    this.db.run("BEGIN IMMEDIATE");
    try {
      this.db.run(
        "INSERT INTO workspaces(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload",
        [s.userId, s.revision, JSON.stringify(s)],
      );
      this.db.run("COMMIT");
    } catch (e) {
      this.db.run("ROLLBACK");
      throw e;
    }
    try {
      this.saveFile(this.file, this.db.export());
    } catch (error) {
      // A rejected command must not remain visible only in memory and disappear
      // after restart. Restore precisely the previous row before reporting it.
      if (previous) {
        this.db.run("UPDATE workspaces SET revision=?,payload=? WHERE user_id=?",
          [previous.revision, previous.payload, s.userId]);
      } else {
        this.db.run("DELETE FROM workspaces WHERE user_id=?", [s.userId]);
      }
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}
