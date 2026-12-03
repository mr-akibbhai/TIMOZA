import { expect, it, vi } from "vitest";
import { applyCommand, emptySnapshot, expiryEventId, needsExpiryCompletion } from "@timoza/core";
import { orderNoteTasks } from "@timoza/utils";
import { trayWindowActions } from "../../apps/desktop/src/tray-actions";

const input = (title: string, deadline = "2027-12-10T12:00:00Z") => ({ title, deadline, timezone: "Asia/Dhaka", description: "Retain my syllabus", priority: "medium" as const, categoryId: null, labels: [], reminderMinutes: [60] });
function fixture() {
  let s = applyCommand(emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e"), { type: "workspace", name: "Study" });
  const note = s.data.workspaces[0].id;
  s = applyCommand(s, { type: "createTask", workspaceId: note, input: input("A") });
  s = applyCommand(s, { type: "createTask", workspaceId: note, input: input("B", "2027-12-20T12:00:00Z") });
  return { s, note, id: s.data.tasks[0].id };
}
it("derives active deadlines, missing deadlines and Done order stably without mutation", () => {
  const tasks = [{ id: "done", status: "completed", deadline: "2020-01-01" }, { id: "late", status: "open", deadline: "2027-12-20" }, { id: "none", status: "open", deadline: null }, { id: "early", status: "open", deadline: "2027-12-10" }, { id: "tie", status: "open", deadline: "2027-12-10" }];
  const before = structuredClone(tasks);
  expect(orderNoteTasks(tasks).map(t => t.id)).toEqual(["early", "tie", "late", "none", "done"]); expect(tasks).toEqual(before);
  expect(orderNoteTasks([{ status: "open", deadline: "invalid" }, { status: "open", deadline: "2027-01-01" }])[0].deadline).toBe("2027-01-01");
});
it("manual Done, repeated Done, reopening and archive preserve IDs and note membership", () => {
  const { s, id, note } = fixture(), task = s.data.tasks[0];
  const done = applyCommand(s, { type: "taskAction", id, action: "complete" });
  const repeated = applyCommand(done, { type: "taskAction", id, action: "complete" });
  expect(repeated.data).toEqual(done.data); expect(repeated.operations).toEqual(done.operations);
  const active = applyCommand(done, { type: "taskAction", id, action: "reopen" });
  expect(active.data.tasks[0]).toMatchObject({ id, status: "open", deadline: task.deadline, description: task.description });
  const archived = applyCommand(active, { type: "taskAction", id, action: "archive" });
  const restored = applyCommand(archived, { type: "restoreTask", id });
  const twice = applyCommand(restored, { type: "restoreTask", id });
  expect(twice.data).toEqual(restored.data); expect(restored.data.task_cards[0].workspaceId).toBe(note); expect(restored.data.tasks[1]).toEqual(s.data.tasks[1]);
});
it("expiry uses the actual instant, keeps the deadline and queues one immutable completion", () => {
  const { s, id } = fixture(); const before = structuredClone(s);
  const early = applyCommand(s, { type: "expireTasks", now: "2027-12-10T17:59:59+06:00" });
  expect(early.data.tasks[0].status).toBe("open");
  const done = applyCommand(s, { type: "expireTasks", now: "2027-12-10T18:00:00+06:00" });
  expect(done.data.tasks[0]).toMatchObject({ id, status: "completed", deadline: s.data.tasks[0].deadline, completedAt: new Date(s.data.tasks[0].deadline).toISOString() });
  expect(done.data.tasks[1]).toEqual(s.data.tasks[1]);
  expect(done.data.task_events.filter(e => e.id === expiryEventId(s.data.tasks[0]))).toHaveLength(1);
  const again = applyCommand(done, { type: "expireTasks", now: "2027-12-11T00:00:00Z" });
  expect(again.data).toEqual(done.data); expect(again.operations).toEqual(done.operations); expect(s).toEqual(before);
});
it("two offline clients derive identical expiry event, operation identities and payloads", () => {
  const { s } = fixture();
  const a = applyCommand(s, { type: "expireTasks", now: "2027-12-11T00:00:00Z" });
  const b = applyCommand(s, { type: "expireTasks", now: "2027-12-12T00:00:00Z" });
  expect(a.data).toEqual(b.data); expect(a.operations).toEqual(b.operations);
});
it("manual completion of an already due task shares the automatic replay identity", () => {
  const { s, id } = fixture();
  const past = applyCommand(s, { type: "editTask", id, input: input("A", "2020-01-01T00:00:00Z") });
  expect(applyCommand(past, { type: "taskAction", id, action: "complete" }).data).toEqual(applyCommand(past, { type: "expireTasks" }).data);
  expect(applyCommand(past, { type: "taskAction", id, action: "complete" }).operations).toEqual(applyCommand(past, { type: "expireTasks" }).operations);
  expect(expiryEventId({ id, deadline: "2027-12-10T18:00:00+06:00" })).toBe(expiryEventId({ id, deadline: "2027-12-10T12:00:00Z" }));
});
it("restoration uses the latest archival context even when sync changes the event array order", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
    const { s, id } = fixture(); let state = applyCommand(s, { type: "taskAction", id, action: "complete" });
    vi.setSystemTime(new Date("2026-12-02T00:00:00Z")); state = applyCommand(state, { type: "workspace", name: "Destination" }); const target = state.data.workspaces.at(-1)!.id;
    state = applyCommand(state, { type: "taskCard", taskId: id, workspaceId: target });
    vi.setSystemTime(new Date("2026-12-03T00:00:00Z")); state = applyCommand(state, { type: "taskAction", id, action: "archive" });
    const archival = state.data.task_events.find(e => e.taskId === id && e.kind === "archived")!;
    state.data.task_events = [archival, ...state.data.task_events.filter(e => e.id !== archival.id)];
    const restored = applyCommand(state, { type: "restoreTask", id });
    expect(restored.data.task_cards.find(c => c.taskId === id)?.workspaceId).toBe(target);
    expect(restored.data.tasks.find(t => t.id === id)?.status).toBe("open"); expect(restored.data.task_events.find(e => e.id === archival.id)).toEqual(archival);
  } finally { vi.useRealTimers(); }
});
it("explicitly reopening an expired task remains Active and a new deadline rearms expiry", () => {
  const { s, id } = fixture();
  const past = "2020-01-01T00:00:00Z";
  let state = applyCommand(s, { type: "editTask", id, input: input("A", past) });
  state = applyCommand(state, { type: "expireTasks" });
  state = applyCommand(state, { type: "taskAction", id, action: "reopen" });
  expect(needsExpiryCompletion(state.data.tasks[0], state.data.task_events, Date.now())).toBe(false);
  expect(applyCommand(state, { type: "expireTasks" }).data.tasks[0].status).toBe("open");
  state = applyCommand(state, { type: "editTask", id, input: input("A", "2020-01-02T00:00:00Z") });
  expect(applyCommand(state, { type: "expireTasks" }).data.tasks[0].status).toBe("completed");
});
it("expiry leaves archived, cancelled and deleted task records unchanged", () => {
  const { s, id } = fixture();
  for (const action of ["archive", "cancel", "delete"] as const) {
    const changed = applyCommand(s, { type: "taskAction", id, action });
    expect(applyCommand(changed, { type: "expireTasks", now: "2028-01-01T00:00:00Z" }).data.tasks[0]).toEqual(changed.data.tasks[0]);
  }
});
it("tray Show Window and intentional Exit TIMOZA call only their dedicated handlers", () => {
  const show = vi.fn(), exit = vi.fn(), items = trayWindowActions(show, exit);
  expect(items.map(i => i.label)).toEqual(["Show Window", "Exit TIMOZA"]);
  items[0].click(); expect(show).toHaveBeenCalledOnce(); expect(exit).not.toHaveBeenCalled();
  items[1].click(); expect(exit).toHaveBeenCalledOnce();
});
