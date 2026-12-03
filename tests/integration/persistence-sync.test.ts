import "fake-indexeddb/auto";
import { describe, it, expect, afterEach } from "vitest";
import { v4 } from "uuid";
import { BrowserRepository } from "@timoza/database";
import { SyncEngine, type CloudTransport } from "@timoza/sync";
import {
  entities,
  type Data,
  type Document,
  type Operation,
  type TaskInput,
} from "@timoza/types";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input: TaskInput = {
  title: "Offline task",
  description: "",
  categoryId: null,
  priority: "medium",
  deadline: "2026-12-01T00:00:00Z",
  timezone: "Asia/Dhaka",
  labels: [],
  reminderMinutes: [],
};
const open: BrowserRepository[] = [];
const repo = (name = v4()) => {
  const r = new BrowserRepository(uid, name);
  open.push(r);
  return r;
};
afterEach(() => open.splice(0).forEach((r) => r.close()));
class TestCloud implements CloudTransport {
  data = Object.fromEntries(entities.map((e) => [e, []])) as unknown as Data;
  responses = new Map<string, { conflict: boolean; record: Document }>();
  fail = false;
  async push(op: Operation) {
    if (this.fail) throw Error("Offline");
    if (this.responses.has(op.id)) return this.responses.get(op.id)!;
    const arr = this.data[op.entity] as Document[];
    const index = arr.findIndex((d) => d.id === op.recordId);
    if ((arr[index]?.version ?? 0) !== op.baseVersion)
      return { conflict: true, record: structuredClone(arr[index]) };
    const record = structuredClone(op.record);
    if (index < 0) arr.push(record);
    else arr[index] = record;
    const response = { conflict: false, record };
    this.responses.set(op.id, response);
    return response;
  }
  async pull() {
    return structuredClone(this.data);
  }
}
describe("local repository integration", () => {
  it("two offline expiry clients replay through sync without duplicate completions or conflicts", async () => {
    const a = repo(), b = repo(), cloud = new TestCloud();
    await a.execute({ type: "workspace", name: "Expiry study" });
    const note = (await a.read()).data.workspaces.at(-1)!.id;
    await a.execute({ type: "createTask", workspaceId: note, input });
    const sa = new SyncEngine(a, cloud), sb = new SyncEngine(b, cloud);
    await sa.sync(); await sb.sync();
    const id = (await a.read()).data.tasks[0].id;
    await a.execute({ type: "expireTasks", now: "2027-01-01T00:00:00Z" });
    await b.execute({ type: "expireTasks", now: "2027-01-02T00:00:00Z" });
    await sa.sync(); await sb.sync(); await sa.sync();
    for (const r of [a, b]) {
      const state = await r.read();
      expect(state.conflicts).toHaveLength(0); expect(state.operations).toHaveLength(0);
      expect(state.data.tasks[0]).toMatchObject({ id, status: "completed", deadline: input.deadline });
      expect(state.data.task_events.filter(e => e.taskId === id && e.kind === "completed")).toHaveLength(1);
      expect(state.data.task_cards[0].workspaceId).toBe(note);
    }
    await b.execute({ type: "restoreTask", id }); await sb.sync(); await sa.sync();
    const active = await a.read(); expect(active.data.tasks[0].status).toBe("open");
    await a.execute({ type: "expireTasks", now: "2027-01-03T00:00:00Z" });
    expect((await a.read()).data.tasks[0].status).toBe("open");
  });
  it("concurrent manual completion and expiry serialize to one retained completion event", async () => {
    for (const expiryFirst of [false, true]) {
      const r = repo(); await r.execute({ type: "createTask", input }); const id = (await r.read()).data.tasks[0].id;
      const commands = [{ type: "expireTasks" as const, now: "2027-01-01T00:00:00Z" }, { type: "taskAction" as const, id, action: "complete" as const }];
      await Promise.all((expiryFirst ? commands : [...commands].reverse()).map(c => r.execute(c)));
      const state = await r.read(); expect(state.data.tasks).toHaveLength(1);
      expect(state.data.tasks[0]).toMatchObject({ id, status: "completed", description: input.description, deadline: input.deadline });
      expect(state.data.task_events.filter(e => e.taskId === id && e.kind === "completed")).toHaveLength(1);
    }
  });
  it("persists hidden history per account without erasing history or adding sync operations", async () => {
    const name = v4(), a = repo(name);
    await a.execute({ type: "createTask", input });
    const before = await a.read(), ids = before.data.task_events.map((e) => e.id);
    await a.execute({ type: "historyVisibility", ids, hidden: true }); a.close();
    const reopened = repo(name), hidden = await reopened.read();
    expect(hidden.hiddenHistoryIds).toEqual(ids);
    expect(hidden.data).toEqual(before.data); expect(hidden.operations).toEqual(before.operations);
    const other = new BrowserRepository(v4(), name); open.push(other);
    expect((await other.read()).hiddenHistoryIds).toEqual([]);
  });
  it("survives close/reopen and keeps the sync queue", async () => {
    const name = v4(),
      a = repo(name);
    await a.execute({ type: "createTask", input });
    a.close();
    const b = repo(name);
    const s = await b.read();
    expect(s.data.tasks[0].title).toBe("Offline task");
    expect(s.operations.some((o) => o.entity === "tasks")).toBe(true);
  });
  it("serializes simultaneous edits without dropping tasks", async () => {
    const r = repo();
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        r.execute({
          type: "createTask",
          input: { ...input, title: `Task ${i}` },
        }),
      ),
    );
    expect((await r.read()).data.tasks).toHaveLength(12);
  });
  it("isolates local accounts in one database", async () => {
    const name = v4();
    const a = repo(name);
    await a.execute({ type: "createTask", input });
    const b = new BrowserRepository(v4(), name);
    open.push(b);
    expect((await b.read()).data.tasks).toHaveLength(0);
  });
});
describe("sync orchestration integration with simulated transport", () => {
  it("persists an offline syllabus and restores the same completed/archived task across clients", async () => {
    const name = v4(), a = repo(name), b = repo(), cloud = new TestCloud();
    await a.execute({ type: "workspace", name: "Original note" });
    const workspaceId = (await a.read()).data.workspaces[0].id;
    await a.execute({ type: "createTask", input, workspaceId });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const task = (await a.read()).data.tasks[0];
    await a.execute({ type: "syllabus", id: task.id, text: "Offline syllabus\nSecond line", expectedVersion: task.version });
    cloud.fail = true; await expect(new SyncEngine(a, cloud).sync()).rejects.toThrow("Offline");
    a.close(); const reopened = repo(name);
    expect((await reopened.read()).data.tasks[0].description).toBe("Offline syllabus\nSecond line");
    cloud.fail = false; await new SyncEngine(reopened, cloud).sync(); await new SyncEngine(b, cloud).sync();
    await b.execute({ type: "taskAction", id: task.id, action: "complete" });
    await b.execute({ type: "taskAction", id: task.id, action: "archive" });
    await new SyncEngine(b, cloud).sync(); await new SyncEngine(reopened, cloud).sync();
    await reopened.execute({ type: "restoreTask", id: task.id });
    await new SyncEngine(reopened, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const final = await b.read();
    expect(final.data.tasks).toHaveLength(1);
    expect(final.data.tasks[0]).toMatchObject({ id: task.id, deadline: task.deadline, description: "Offline syllabus\nSecond line", status: "open", archived: false });
    expect(final.data.task_cards[0]).toMatchObject({ taskId: task.id, workspaceId });
    expect(final.data.task_events.some((e) => e.kind === "completed" && e.taskId === task.id)).toBe(true);
  });
  it("retains conflicting syllabus drafts when two offline clients edit the same task", async () => {
    const a = repo(), b = repo(), cloud = new TestCloud();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const task = (await a.read()).data.tasks[0];
    await a.execute({ type: "syllabus", id: task.id, text: "Client A draft", expectedVersion: task.version });
    await b.execute({ type: "syllabus", id: task.id, text: "Client B draft", expectedVersion: task.version });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const conflict = (await b.read()).conflicts.find((c) => c.recordId === task.id)!;
    expect(conflict.local).toMatchObject({ description: "Client B draft" });
    expect(conflict.remote).toMatchObject({ description: "Client A draft" });
  });
  it("syncs offline task lists across two clients without duplicates or sharing local history visibility", async () => {
    const cloud = new TestCloud(), a = repo(), b = repo();
    await a.execute({ type: "workspace", name: "Study" });
    await a.execute({ type: "workspace", name: "Personal" });
    const [study, personal] = (await a.read()).data.workspaces;
    await a.execute({ type: "createTask", input, workspaceId: study.id });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    cloud.fail = true;
    await a.execute({ type: "createTask", input: { ...input, title: "Offline A" }, workspaceId: study.id });
    await b.execute({ type: "createTask", input: { ...input, title: "Offline B" }, workspaceId: personal.id });
    await expect(new SyncEngine(a, cloud).sync()).rejects.toThrow("Offline");
    expect((await a.read()).operations.length).toBeGreaterThan(0);
    const ids = (await a.read()).data.task_events.map((e) => e.id);
    await a.execute({ type: "historyVisibility", ids, hidden: true });
    cloud.fail = false;
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync(); await new SyncEngine(a, cloud).sync();
    const sa = await a.read(), sb = await b.read();
    expect(new Set(sa.data.tasks.map((t) => t.id)).size).toBe(3);
    expect(sa.data.tasks.map((t) => t.id).sort()).toEqual(sb.data.tasks.map((t) => t.id).sort());
    expect(sa.data.task_cards).toHaveLength(3);
    expect(sa.hiddenHistoryIds).toEqual(ids); expect(sb.hiddenHistoryIds).toEqual([]);
    expect(sa.data.task_events.every((e) => !!e.context)).toBe(true);
    expect(sa.operations).toHaveLength(0);
  });
  it("keeps both move destinations on conflict and preserves task IDs/history through resolution", async () => {
    const cloud = new TestCloud(), a = repo(), b = repo();
    await a.execute({ type: "workspace", name: "Study" });
    await a.execute({ type: "workspace", name: "Personal" });
    const [study, personal] = (await a.read()).data.workspaces;
    await a.execute({ type: "createTask", input, workspaceId: study.id });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const original = (await a.read()).data.tasks[0];
    await a.execute({ type: "taskCard", taskId: original.id, workspaceId: personal.id });
    await b.execute({ type: "taskCard", taskId: original.id, workspaceId: null });
    await new SyncEngine(a, cloud).sync(); await new SyncEngine(b, cloud).sync();
    const draft = await b.read(), conflict = draft.conflicts.find((c) => c.entity === "task_cards")!;
    expect(conflict.local).toMatchObject({ workspaceId: null });
    expect(conflict.remote).toMatchObject({ workspaceId: personal.id });
    expect(draft.data.tasks[0].id).toBe(original.id);
    await b.execute({ type: "resolve", id: conflict.id, choice: "local" });
    await new SyncEngine(b, cloud).sync(); await new SyncEngine(a, cloud).sync();
    expect((await a.read()).data.task_cards[0].workspaceId).toBeNull();
    expect((await a.read()).data.task_events.find((e) => e.kind === "created")?.context?.workspaceId).toBe(study.id);
  });
  it("persists independent workspace layouts across restarts and detects two-client layout conflicts", async () => {
    const cloud = new TestCloud(),
      a = repo(),
      b = repo();
    await a.execute({ type: "workspace", name: "University" });
    const workspaceId = (await a.read()).data.workspaces[0].id;
    await a.execute({ type: "createTask", input, workspaceId });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const taskId = (await a.read()).data.tasks[0].id;
    await a.execute({
      type: "taskCard",
      taskId,
      layout: { width: 440, height: 460, mode: "expanded" },
    });
    await b.execute({
      type: "taskCard",
      taskId,
      layout: { width: 260, mode: "compact" },
    });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const draft = await b.read();
    expect(draft.conflicts).toHaveLength(1);
    expect(draft.conflicts[0].entity).toBe("task_cards");
    expect(
      (draft.conflicts[0].local as { layout: { width: number } }).layout.width,
    ).toBe(260);
    expect(
      (draft.conflicts[0].remote as { layout: { width: number } }).layout.width,
    ).toBe(440);
    await b.execute({
      type: "resolve",
      id: draft.conflicts[0].id,
      choice: "local",
    });
    await new SyncEngine(b, cloud).sync();
    await new SyncEngine(a, cloud).sync();
    expect((await a.read()).data.task_cards[0].layout.width).toBe(260);
    expect((await a.read()).data.task_cards[0].workspaceId).toBe(workspaceId);
    expect((await a.read()).operations).toHaveLength(0);
  });
  it("preserves edits made after conflict detection when keeping local", async () => {
    const cloud = new TestCloud(),
      a = repo(),
      b = repo();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const id = (await a.read()).data.tasks[0].id;
    await a.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Cloud edit" },
    });
    await b.execute({
      type: "editTask",
      id,
      input: { ...input, title: "First local draft" },
    });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    await b.execute({
      type: "editTask",
      id,
      input: {
        ...input,
        title: "Latest local draft",
        description: "Keep this too",
      },
    });
    const c = (await b.read()).conflicts[0];
    expect(c.local).toMatchObject({ title: "Latest local draft" });
    await expect(
      b.execute({
        type: "resolve",
        id: c.id,
        choice: "local",
        expectedLocalVersion: c.local.version - 1,
      }),
    ).rejects.toThrow("local draft changed");
    expect((await b.read()).conflicts).toHaveLength(1);
    await b.execute({ type: "resolve", id: c.id, choice: "local" });
    await new SyncEngine(b, cloud).sync();
    expect(cloud.data.tasks[0]).toMatchObject({
      title: "Latest local draft",
      description: "Keep this too",
    });
    expect((await b.read()).operations).toHaveLength(0);
  });
  it("replays a server-committed operation after the response is lost and the repository restarts", async () => {
    const name = v4(),
      a = repo(name),
      cloud = new TestCloud();
    await a.execute({ type: "createTask", input });
    const push = cloud.push.bind(cloud);
    let disconnect = true;
    cloud.push = async (op) => {
      const result = await push(op);
      if (disconnect && op.entity === "tasks") {
        disconnect = false;
        throw Error("Response lost");
      }
      return result;
    };
    await expect(new SyncEngine(a, cloud).sync()).rejects.toThrow(
      "Response lost",
    );
    a.close();
    const b = repo(name);
    await new SyncEngine(b, cloud).sync();
    expect(cloud.data.tasks).toHaveLength(1);
    expect(cloud.data.task_events).toHaveLength(1);
    expect((await b.read()).operations).toHaveLength(0);
  });
  it("stops queued requests after an account transition and retains the unacknowledged operation", async () => {
    const r = repo(),
      cloud = new TestCloud();
    const original = await r.read();
    let release!: () => void;
    let started!: () => void;
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const push = cloud.push.bind(cloud);
    let calls = 0;
    cloud.push = async (op) => {
      calls++;
      started();
      await gate;
      return push(op);
    };
    const engine = new SyncEngine(r, cloud);
    const pending = engine.sync();
    await ready;
    engine.stop();
    release();
    await pending;
    expect(calls).toBe(1);
    expect((await r.read()).operations).toHaveLength(
      original.operations.length,
    );
    expect((await r.read()).lastSyncedAt).toBeNull();
    await new SyncEngine(r, cloud).sync();
    expect((await r.read()).operations).toHaveLength(0);
  });
  it("synchronizes offline creates and sequential edits after reconnecting", async () => {
    const r = repo(),
      cloud = new TestCloud();
    let s = await r.execute({ type: "createTask", input });
    await r.execute({
      type: "editTask",
      id: s.data.tasks[0].id,
      input: { ...input, title: "Edited offline" },
    });
    const engine = new SyncEngine(r, cloud);
    cloud.fail = true;
    await expect(engine.sync()).rejects.toThrow("Offline");
    expect((await r.read()).operations.length).toBeGreaterThan(0);
    cloud.fail = false;
    await engine.sync();
    s = await r.read();
    expect(s.operations).toHaveLength(0);
    expect(cloud.data.tasks[0].title).toBe("Edited offline");
    expect(s.lastSyncedAt).toBeTruthy();
  });
  it("pulls records onto another device without duplicates", async () => {
    const cloud = new TestCloud();
    const a = repo();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync();
    const b = repo();
    await new SyncEngine(b, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    expect((await b.read()).data.tasks).toHaveLength(1);
  });
  it("detects simultaneous edits and retains the complete local draft", async () => {
    const cloud = new TestCloud(),
      a = repo(),
      b = repo();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const id = (await a.read()).data.tasks[0].id;
    await a.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Device A" },
    });
    await b.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Device B" },
    });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const s = await b.read();
    expect(s.conflicts).toHaveLength(1);
    expect(s.conflicts[0].local).toMatchObject({ title: "Device B" });
    expect(s.conflicts[0].remote).toMatchObject({ title: "Device A" });
    expect(s.data.tasks[0].title).toBe("Device B");
  });
  it("retries conflict resolution with the remote base version", async () => {
    const cloud = new TestCloud(),
      a = repo(),
      b = repo();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const id = (await a.read()).data.tasks[0].id;
    await a.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Cloud" },
    });
    await b.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Local" },
    });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const c = (await b.read()).conflicts[0];
    await b.execute({ type: "resolve", id: c.id, choice: "local" });
    await new SyncEngine(b, cloud).sync();
    expect((await b.read()).conflicts).toHaveLength(0);
    expect(cloud.data.tasks[0].title).toBe("Local");
    expect(cloud.data.tasks[0].version).toBe(3);
  });
  it("can choose cloud without discarding unrelated queued records", async () => {
    const cloud = new TestCloud(),
      a = repo(),
      b = repo();
    await a.execute({ type: "createTask", input });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    const id = (await a.read()).data.tasks[0].id;
    await a.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Cloud" },
    });
    await b.execute({
      type: "editTask",
      id,
      input: { ...input, title: "Local" },
    });
    await new SyncEngine(a, cloud).sync();
    await new SyncEngine(b, cloud).sync();
    await b.execute({
      type: "createTask",
      input: { ...input, title: "Unrelated" },
    });
    const c = (await b.read()).conflicts[0];
    await b.execute({ type: "resolve", id: c.id, choice: "remote" });
    await new SyncEngine(b, cloud).sync();
    expect((await b.read()).data.tasks.map((t) => t.title)).toContain(
      "Unrelated",
    );
    expect((await b.read()).data.tasks.find((t) => t.id === id)?.title).toBe(
      "Cloud",
    );
  });
  it("ignores overlapping sync invocations", async () => {
    const cloud = new TestCloud(),
      r = repo();
    await r.execute({ type: "createTask", input });
    const engine = new SyncEngine(r, cloud);
    await Promise.all([engine.sync(), engine.sync(), engine.sync()]);
    expect(cloud.data.tasks).toHaveLength(1);
  });
});
