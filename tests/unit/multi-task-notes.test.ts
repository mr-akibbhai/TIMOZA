import { describe, expect, it, vi } from "vitest";
import { v4 } from "uuid";
import { applyCommand, countdown, emptySnapshot, exportBackup, normalizeSnapshot, taskState, validateBackup, validateCommand } from "@timoza/core";
import type { Command, TaskInput } from "@timoza/types";
import { assertWorkspaceCommand } from "../../apps/desktop/src/workspace-policy";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input: TaskInput = { title: "Python research", description: "Original description\nSecond line", deadline: "2027-01-01T12:00:00Z", timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: ["study"], reminderMinutes: [] };
function fixture() {
  let state = applyCommand(emptySnapshot(uid), { type: "workspace", name: "Study Tasks" });
  state = applyCommand(state, { type: "workspace", name: "Personal Tasks" });
  const [a, b] = state.data.workspaces;
  for (let i = 0; i < 3; i++) state = applyCommand(state, { type: "createTask", input: { ...input, title: `Study ${i}` }, workspaceId: a.id });
  state = applyCommand(state, { type: "createTask", input: { ...input, title: "Personal task" }, workspaceId: b.id });
  return { state, a, b };
}
describe("multiple tasks per stable note", () => {
  it("creates distinct notes and keeps every task explicitly assigned without replacing notes", () => {
    const { state, a, b } = fixture();
    expect(a.id).not.toBe(b.id);
    expect(state.data.workspaces.map((w) => w.name)).toEqual(["Study Tasks", "Personal Tasks"]);
    expect(state.data.task_cards.filter((c) => c.workspaceId === a.id)).toHaveLength(3);
    expect(state.data.task_cards.filter((c) => c.workspaceId === b.id)).toHaveLength(1);
    expect(new Set(state.data.tasks.map((t) => t.id)).size).toBe(4);
    expect(state.data.user_settings[0].timezone).toBe("Asia/Dhaka");
  });
  it("moves one task, retaining its task record, deadline, identity and original history context", () => {
    const { state, a, b } = fixture(); const task = state.data.tasks[0];
    const created = state.data.task_events.find((e) => e.taskId === task.id)!;
    expect(created.context).toMatchObject({ workspaceId: a.id, workspaceName: a.name, deadline: input.deadline, description: input.description });
    const next = applyCommand(state, { type: "taskCard", taskId: task.id, workspaceId: b.id });
    expect(next.data.tasks[0]).toEqual(task);
    expect(next.data.task_events.find((e) => e.id === created.id)).toEqual(created);
    expect(next.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(b.id);
    expect(next.data.task_events.at(-1)?.detail).toBe("Moved from Study Tasks to Personal Tasks");
  });
  it("preserves completion snapshots after later edits, moves and note renames", () => {
    let { state, a, b } = fixture(); const id = state.data.tasks[0].id;
    state = applyCommand(state, { type: "taskAction", id, action: "complete" });
    const completed = state.data.task_events.find((e) => e.taskId === id && e.kind === "completed")!;
    state = applyCommand(state, { type: "editTask", id, input: { ...input, title: "Changed title", description: "New description", deadline: "2028-01-01T00:00:00Z" } });
    state = applyCommand(state, { type: "taskCard", taskId: id, workspaceId: b.id });
    state = applyCommand(state, { type: "workspace", id: a.id, name: "Renamed" });
    expect(state.data.task_events.find((e) => e.id === completed.id)).toEqual(completed);
    expect(completed.context).toMatchObject({ workspaceName: "Study Tasks", deadline: input.deadline, description: input.description, status: "completed", completedAt: expect.any(String) });
    state = applyCommand(state, { type: "taskAction", id, action: "reopen" });
    expect(state.data.tasks[0].completedAt).toBeNull();
    expect(state.data.tasks[0].status).toBe("open");
  });
  it("never completes an expired task or changes a different task's countdown", () => {
    let { state } = fixture(); const [first, second] = state.data.tasks;
    state = applyCommand(state, { type: "editTask", id: first.id, input: { ...input, deadline: "2026-01-01T00:00:00Z" } });
    state = applyCommand(state, { type: "maintain", now: "2026-12-01T00:00:00Z" });
    expect(taskState(state.data.tasks[0], Date.parse("2026-12-01T00:00:00Z"))).toBe("overdue");
    expect(state.data.tasks[0].status).toBe("open");
    expect(state.data.tasks[1]).toEqual(second);
    expect(countdown(second.deadline, Date.parse("2026-12-01T00:00:00Z")).overdue).toBe(false);
    expect(state.data.task_events.some((e) => e.taskId === first.id && e.kind === "completed")).toBe(false);
  });
  it.each([null, "other"])("archives a note after moving all its tasks safely to %s", (destination) => {
    let { state, a, b } = fixture(); const [first, second] = state.data.tasks;
    state = applyCommand(state, { type: "taskAction", id: first.id, action: "complete" });
    state = applyCommand(state, { type: "taskAction", id: second.id, action: "delete" });
    const before = structuredClone(state), destinationId = destination ? b.id : null;
    state = applyCommand(state, { type: "archiveWorkspace", id: a.id, destinationId });
    expect(state.data.tasks).toEqual(before.data.tasks);
    expect(state.data.task_events.slice(0, before.data.task_events.length)).toEqual(before.data.task_events);
    expect(state.data.task_cards.filter((c) => c.workspaceId === a.id)).toHaveLength(0);
    expect(state.data.task_cards.filter((c) => before.data.task_cards.some((old) => old.taskId === c.taskId && old.workspaceId === a.id)).every((c) => c.workspaceId === destinationId)).toBe(true);
    expect(state.data.workspaces.find((w) => w.id === a.id)?.layout.closed).toBe(true);
    expect(state.data.workspaces.find((w) => w.id === b.id)).toEqual(b);
    const again = applyCommand(state, { type: "archiveWorkspace", id: a.id, destinationId });
    expect(again.operations).toEqual(state.operations);
  });
  it("rejects invalid note destinations without changing the original snapshot", () => {
    const { state, a } = fixture(), before = structuredClone(state);
    expect(() => applyCommand(state, { type: "archiveWorkspace", id: a.id, destinationId: a.id })).toThrow();
    expect(() => applyCommand(state, { type: "archiveWorkspace", id: a.id, destinationId: v4() })).toThrow();
    expect(state).toEqual(before);
    const archived = applyCommand(state, { type: "workspace", id: a.id, layout: { closed: true } });
    expect(() => applyCommand(archived, { type: "createTask", input, workspaceId: a.id })).toThrow("archived");
  });
  it("retains recurring note assignment and stable occurrence UUIDs during maintenance", () => {
    const { state: original, a } = fixture();
    const state = applyCommand(original, { type: "createTask", input, workspaceId: a.id, recurrence: {
      frequency: "daily", interval: 1, start: "2027-01-01T12:00:00Z", end: "2027-01-05T12:00:00Z", timezone: "Asia/Dhaka", weekdays: [], monthDay: 1, exceptions: [],
    } });
    const next = applyCommand(state, { type: "maintain", now: "2027-01-01T00:00:00Z" });
    const repeated = applyCommand(next, { type: "maintain", now: "2027-01-01T00:00:00Z" });
    expect(repeated.data.tasks.map((t) => t.id)).toEqual(next.data.tasks.map((t) => t.id));
    expect(repeated.data.tasks.filter((t) => t.seriesId).every((t) => repeated.data.task_cards.some((c) => c.taskId === t.id && c.workspaceId === a.id))).toBe(true);
  });
  it("keeps future occurrences in the series note after moving one occurrence, independent of card order", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    try {
      const { state: original, a, b } = fixture();
      let state = applyCommand(original, { type: "createTask", input, workspaceId: a.id, recurrence: {
        frequency: "daily", interval: 1, start: "2027-01-01T12:00:00Z", end: "2027-12-31T12:00:00Z", timezone: "Asia/Dhaka", weekdays: [], monthDay: 1, exceptions: [],
      } });
      const first = state.data.tasks.find((t) => t.seriesId)!;
      state = applyCommand(state, { type: "taskCard", taskId: first.id, workspaceId: b.id });
      const reordered = structuredClone(state); reordered.data.task_cards.reverse();
      const ids = new Set(state.data.tasks.map((t) => t.id));
      const next = applyCommand(state, { type: "maintain", now: "2027-04-01T00:00:00Z" });
      const other = applyCommand(reordered, { type: "maintain", now: "2027-04-01T00:00:00Z" });
      const generated = next.data.tasks.filter((t) => !ids.has(t.id));
      expect(generated.length).toBeGreaterThan(0);
      for (const task of generated) {
        expect(next.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(a.id);
        expect(other.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(a.id);
      }
      expect(next.data.task_cards.find((c) => c.taskId === first.id)?.workspaceId).toBe(b.id);
    } finally { vi.useRealTimers(); }
  });
});
describe("retained history with account-scoped local visibility", () => {
  it("hides/restores individual, selected and all entries without changing data or sync records", () => {
    const { state } = fixture(), ids = state.data.task_events.map((e) => e.id);
    let next = applyCommand(state, { type: "historyVisibility", ids: ids.slice(0, 2), hidden: true });
    expect(next.hiddenHistoryIds).toEqual(ids.slice(0, 2));
    next = applyCommand(next, { type: "historyVisibility", ids, hidden: true });
    expect(new Set(next.hiddenHistoryIds).size).toBe(ids.length);
    expect(next.data).toEqual(state.data); expect(next.operations).toEqual(state.operations); expect(next.conflicts).toEqual(state.conflicts);
    next = applyCommand(next, { type: "historyVisibility", ids, hidden: false });
    expect(next.hiddenHistoryIds).toEqual([]);
  });
  it("rejects other-account history and malformed visibility commands", () => {
    const { state } = fixture();
    expect(() => applyCommand(emptySnapshot(v4()), { type: "historyVisibility", ids: [state.data.task_events[0].id], hidden: true })).toThrow("this account");
    expect(() => validateCommand({ type: "historyVisibility", ids: ["bad"], hidden: true })).toThrow();
    expect(() => validateCommand({ type: "historyVisibility", ids: [], hidden: "yes" })).toThrow();
  });
  it("loads older snapshots and backups without inventing historical snapshots or changing UUIDs", async () => {
    const { state } = fixture();
    const legacy = structuredClone(state); delete legacy.hiddenHistoryIds;
    for (const e of legacy.data.task_events) delete e.context;
    const normalized = normalizeSnapshot(legacy);
    expect(normalized.hiddenHistoryIds).toEqual([]);
    expect(normalized.data.task_events.every((e) => !e.context)).toBe(true);
    expect(normalized.data.tasks).toEqual(state.data.tasks);
    const restored = await validateBackup(await exportBackup(legacy), uid);
    expect(restored.data).toEqual(legacy.data);
  });
});
describe("native note command scope", () => {
  it("allows task actions only for tasks assigned to the current note", () => {
    const { state, a, b } = fixture();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "createTask", workspaceId: a.id, input })).not.toThrow();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "createTask", workspaceId: b.id, input })).toThrow();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "taskAction", id: state.data.tasks[3].id, action: "delete" })).toThrow();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "taskCard", taskId: state.data.tasks[0].id, workspaceId: b.id })).not.toThrow();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "workspace", name: "Another note" })).not.toThrow();
    expect(() => assertWorkspaceCommand(state, a.id, { type: "workspace", id: b.id, name: "Wrong" })).toThrow();
  });
  it("rejects global restore, sync, account and history operations from a floating note", () => {
    const { state, a } = fixture();
    for (const command of [{ type: "restore", data: state.data }, { type: "pull", data: state.data }, { type: "maintain" }, { type: "historyVisibility", ids: [], hidden: true }] as Command[])
      expect(() => assertWorkspaceCommand(state, a.id, command)).toThrow();
  });
  it("prevents series edits from reaching occurrences assigned to another note", () => {
    const { state, a } = fixture(), seriesId = v4();
    state.data.tasks[0].seriesId = seriesId; state.data.tasks[3].seriesId = seriesId;
    expect(() => assertWorkspaceCommand(state, a.id, { type: "editTask", id: state.data.tasks[0].id, input, scope: "series" })).toThrow("dashboard");
    expect(() => assertWorkspaceCommand(state, a.id, { type: "editTask", id: state.data.tasks[0].id, input, scope: "one" })).not.toThrow();
  });
});
