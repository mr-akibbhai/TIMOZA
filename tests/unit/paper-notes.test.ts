import { describe, expect, it } from "vitest";
import { applyCommand, emptySnapshot, validateCommand } from "@timoza/core";
import type { TaskInput } from "@timoza/types";
import { assertWorkspaceCommand } from "../../apps/desktop/src/workspace-policy";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input: TaskInput = { title: "Task 1", description: "Syllabus one\nsecond line", deadline: "2027-02-01T12:00:00Z", timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: [], reminderMinutes: [60] };
function fixture() {
  let s = applyCommand(emptySnapshot(uid), { type: "workspace", name: "Study" });
  const id = s.data.workspaces[0].id;
  for (let i = 1; i <= 3; i++) s = applyCommand(s, { type: "createTask", input: { ...input, title: `Task ${i}` }, workspaceId: id });
  return { s, id };
}
describe("paper notes preserve existing task and sync identities", () => {
  it("saves one syllabus without overwriting another task or concurrent deadline/title fields", () => {
    const { s } = fixture(), [first, second] = s.data.tasks;
    const next = applyCommand(s, validateCommand({ type: "syllabus", id: first.id, text: "Updated\nSyllabus", expectedVersion: first.version }));
    expect(next.data.tasks[0]).toEqual({ ...first, description: "Updated\nSyllabus", version: first.version + 1, updatedAt: expect.any(String) });
    expect(next.data.tasks[1]).toEqual(second);
    expect(next.operations.slice(0, s.operations.length)).toEqual(s.operations);
    expect(next.data.task_events.at(-1)?.context?.description).toBe("Updated\nSyllabus");
    expect(() => applyCommand(next, { type: "syllabus", id: first.id, text: "Stale draft", expectedVersion: first.version })).toThrow("changed elsewhere");
    expect(next.data.tasks[0].description).toBe("Updated\nSyllabus");
  });
  it("completes and restores only the chosen task in its original note, with immutable completion history", () => {
    let { s, id } = fixture(); const [first, second] = s.data.tasks;
    s = applyCommand(s, { type: "taskAction", id: first.id, action: "complete" });
    const completed = structuredClone(s.data.task_events.at(-1));
    s = applyCommand(s, { type: "taskAction", id: first.id, action: "archive" });
    const before = structuredClone(s);
    s = applyCommand(s, { type: "restoreTask", id: first.id });
    expect(s.data.tasks[0]).toMatchObject({ ...input, id: first.id, title: first.title, status: "open", archived: false, completedAt: null });
    expect(s.data.tasks[1]).toEqual(second);
    expect(s.data.task_cards.find((c) => c.taskId === first.id)?.workspaceId).toBe(id);
    expect(s.data.task_events.find((e) => e.id === completed!.id)).toEqual(completed);
    expect(s.operations.slice(0, before.operations.length)).toEqual(before.operations);
    const repeated = applyCommand(s, { type: "restoreTask", id: first.id });
    expect(repeated.data).toEqual(s.data); expect(repeated.operations).toEqual(s.operations);
    expect(repeated.data.tasks).toHaveLength(3); expect(repeated.data.workspaces).toHaveLength(1);
  });
  it("unarchives an existing original note rather than replacing its UUID", () => {
    let { s, id } = fixture(); const task = s.data.tasks[0];
    s = applyCommand(s, { type: "taskAction", id: task.id, action: "complete" });
    s = applyCommand(s, { type: "archiveWorkspace", id, destinationId: null });
    s = applyCommand(s, { type: "restoreTask", id: task.id });
    expect(s.data.workspaces).toHaveLength(1);
    expect(s.data.workspaces[0]).toMatchObject({ id, layout: { closed: false } });
    expect(s.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(id);
  });
  it("lazily gives legacy/unassigned tasks one reusable recovered note without rewriting task/outbox data", () => {
    let s = applyCommand(emptySnapshot(uid), { type: "createTask", input });
    s = applyCommand(s, { type: "createTask", input: { ...input, title: "Legacy 2" } });
    const before = structuredClone(s);
    s = applyCommand(s, { type: "restoreTask", id: s.data.tasks[0].id });
    s = applyCommand(s, { type: "restoreTask", id: s.data.tasks[1].id });
    expect(s.data.tasks).toEqual(before.data.tasks); expect(s.data.task_events).toEqual(before.data.task_events);
    expect(s.operations.slice(0, before.operations.length)).toEqual(before.operations);
    expect(s.data.workspaces).toHaveLength(1); expect(new Set(s.data.task_cards.map((c) => c.workspaceId)).size).toBe(1);
    expect(s.data.task_cards.map((c) => c.id)).toEqual(s.data.tasks.map((t) => t.id));
  });
  it("returns a completed task to its original note after that note was archived into another collection", () => {
    let { s, id } = fixture(); const task = s.data.tasks[0];
    s = applyCommand(s, { type: "taskAction", id: task.id, action: "complete" });
    s = applyCommand(s, { type: "workspace", name: "Destination" }); const destinationId = s.data.workspaces.at(-1)!.id;
    s = applyCommand(s, { type: "archiveWorkspace", id, destinationId });
    expect(s.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(destinationId);
    const before = structuredClone(s);
    s = applyCommand(s, { type: "restoreTask", id: task.id });
    expect(s.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId).toBe(id);
    expect(s.data.workspaces.find((w) => w.id === id)?.layout.closed).toBe(false);
    expect(s.data.tasks[0]).toMatchObject({ id: task.id, title: task.title, description: task.description, deadline: task.deadline, status: "open" });
    expect(s.data.tasks.slice(1)).toEqual(before.data.tasks.slice(1));
    expect(s.operations.slice(0, before.operations.length)).toEqual(before.operations);
  });
  it("recreates a missing note without copying its task or series identity", () => {
    const { s: original } = fixture(); const s = structuredClone(original), task = s.data.tasks[0];
    s.data.workspaces = []; s.data.task_cards = [];
    const next = applyCommand(s, { type: "restoreTask", id: task.id });
    expect(next.data.tasks).toEqual(s.data.tasks); expect(next.data.recurring_series).toEqual(s.data.recurring_series);
    expect(next.data.workspaces).toHaveLength(1); expect(next.data.task_cards[0].taskId).toBe(task.id);
  });
  it("restores suppressed reminders when an archived open task returns", () => {
    let { s } = fixture(); const id = s.data.tasks[0].id;
    s = applyCommand(s, { type: "taskAction", id, action: "archive" });
    s = applyCommand(s, { type: "restoreTask", id });
    expect(s.data.reminders.filter((r) => r.taskId === id).every((r) => !r.suppressedByTask)).toBe(true);
  });
  it("rejects malformed/foreign/deleted tasks and note-scoped global restoration", () => {
    let { s, id } = fixture(); const first = s.data.tasks[0];
    expect(() => validateCommand({ type: "syllabus", id: first.id, text: "x".repeat(10001), expectedVersion: 1 })).toThrow();
    expect(() => validateCommand({ type: "syllabus", id: first.id, text: "", expectedVersion: -1 })).toThrow();
    expect(() => applyCommand(emptySnapshot("9bab1919-28c0-4c81-8fe9-d148922b9abb"), { type: "restoreTask", id: first.id })).toThrow();
    expect(() => assertWorkspaceCommand(s, id, { type: "restoreTask", id: first.id })).toThrow();
    expect(() => assertWorkspaceCommand(s, id, { type: "syllabus", id: "9bab1919-28c0-4c81-8fe9-d148922b9abb", text: "", expectedVersion: 1 })).toThrow();
    s = applyCommand(s, { type: "taskAction", id: first.id, action: "delete" });
    expect(() => applyCommand(s, { type: "restoreTask", id: first.id })).toThrow("Deleted");
  });
});
