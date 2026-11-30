import { beforeAll, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { atomicReplace } from "../../apps/desktop/src/atomic-file";
import { SqliteStore } from "../../apps/desktop/src/sqlite";

fs.mkdirSync(resolve(".tmp"), { recursive: true });
const directory = () => fs.mkdtempSync(resolve(".tmp/sqlite-regression-"));
const failure = (code: string) => Object.assign(new Error("Injected file failure"), { code });

describe("atomic Windows database replacement", () => {
  it.each(["EPERM", "EACCES", "EBUSY"])("retries transient %s without removing the existing file", (code) => {
    const folder = directory(), file = join(folder, "timoza.sqlite");
    fs.writeFileSync(file, "previous");
    const wait = vi.fn(), rename = vi.fn<typeof fs.renameSync>((from, to) => {
      expect(fs.readFileSync(file, "utf8")).toBe("previous");
      if (rename.mock.calls.length < 3) throw failure(code);
      fs.renameSync(from, to);
    });
    atomicReplace(file, Buffer.from("next"), { ...fs, renameSync: rename }, wait);
    expect(rename).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls).toEqual([[20], [40]]);
    expect(fs.readFileSync(file, "utf8")).toBe("next");
    expect(fs.readdirSync(folder)).toEqual(["timoza.sqlite"]);
  });

  it("bounds persistent-lock retries and preserves the original bytes", () => {
    const folder = directory(), file = join(folder, "timoza.sqlite");
    fs.writeFileSync(file, "previous");
    const wait = vi.fn(), rename = vi.fn<typeof fs.renameSync>(() => { throw failure("EPERM"); });
    expect(() => atomicReplace(file, Buffer.from("next"), { ...fs, renameSync: rename }, wait)).toThrow("Injected file failure");
    expect(rename).toHaveBeenCalledTimes(8);
    expect(wait.mock.calls.flat().reduce((sum, n) => sum + n, 0)).toBe(860);
    expect(fs.readFileSync(file, "utf8")).toBe("previous");
    expect(fs.readdirSync(folder)).toEqual(["timoza.sqlite"]);
  });

  it("does not retry an unrelated replacement error", () => {
    const folder = directory(), file = join(folder, "timoza.sqlite");
    fs.writeFileSync(file, "previous");
    const wait = vi.fn(), rename = vi.fn<typeof fs.renameSync>(() => { throw failure("EIO"); });
    expect(() => atomicReplace(file, Buffer.from("next"), { ...fs, renameSync: rename }, wait)).toThrow();
    expect(rename).toHaveBeenCalledTimes(1); expect(wait).not.toHaveBeenCalled();
    expect(fs.readFileSync(file, "utf8")).toBe("previous");
    expect(fs.readdirSync(folder)).toEqual(["timoza.sqlite"]);
  });

  it("never replaces the original after a write or flush failure", () => {
    const folder = directory(), file = join(folder, "timoza.sqlite");
    fs.writeFileSync(file, "previous");
    for (const operation of ["writeFileSync", "fsyncSync"] as const) {
      const rename = vi.fn<typeof fs.renameSync>();
      const operations = { ...fs, renameSync: rename, [operation]: () => { throw failure("ENOSPC"); } };
      expect(() => atomicReplace(file, Buffer.from("next"), operations)).toThrow();
      expect(rename).not.toHaveBeenCalled();
      expect(fs.readFileSync(file, "utf8")).toBe("previous");
      expect(fs.readdirSync(folder)).toEqual(["timoza.sqlite"]);
    }
  });
});

describe("SQLite durability after a rejected save", () => {
  let resources: string;
  beforeAll(() => {
    resources = directory();
    const require = createRequire(import.meta.url);
    fs.copyFileSync(require.resolve("sql.js/dist/sql-wasm.js"), join(resources, "sql-wasm.cjs"));
    fs.copyFileSync(require.resolve("sql.js/dist/sql-wasm.wasm"), join(resources, "sql-wasm.wasm"));
  });

  it("restores the exact existing account row and preserves other accounts after failure", async () => {
    const file = join(directory(), "timoza.sqlite"), owner = randomUUID(), other = randomUUID();
    let blocked = false;
    const store = new SqliteStore(file, resources, (path, bytes) => {
      if (blocked) throw failure("EPERM");
      atomicReplace(path, bytes);
    });
    await store.open();
    try {
      store.execute(owner, { type: "workspace", name: "Saved workspace" });
      store.execute(other, { type: "workspace", name: "Other account" });
      const before = store.read(owner), otherBefore = store.read(other), diskBefore = fs.readFileSync(file);
      blocked = true;
      expect(() => store.execute(owner, { type: "workspace", name: "Rejected workspace" })).toThrow();
      expect(store.read(owner)).toEqual(before); expect(store.read(other)).toEqual(otherBefore);
      expect(fs.readFileSync(file)).toEqual(diskBefore);
      blocked = false;
      store.execute(owner, { type: "workspace", name: "Successful retry" });
    } finally { store.close(); }
    const reopened = new SqliteStore(file, resources); await reopened.open();
    try {
      expect(reopened.read(owner).data.workspaces.map((w) => w.name)).toEqual(["Saved workspace", "Successful retry"]);
      expect(reopened.read(other).data.workspaces.map((w) => w.name)).toEqual(["Other account"]);
    } finally { reopened.close(); }
  });

  it("does not retain an unpersisted new account after an initial-save failure", async () => {
    const file = join(directory(), "timoza.sqlite");
    const save = vi.fn<(path: string, bytes: Uint8Array) => void>(() => { throw failure("EPERM"); });
    const store = new SqliteStore(file, resources, save); await store.open();
    try {
      const owner = randomUUID();
      expect(() => store.read(owner)).toThrow(); expect(() => store.read(owner)).toThrow();
      expect(save).toHaveBeenCalledTimes(2); expect(fs.existsSync(file)).toBe(false);
    } finally { store.close(); }
  });
});
