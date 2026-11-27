import { describe, it, expect } from "vitest";
import {
  applyCommand,
  emptySnapshot,
  normalizeSnapshot,
  exportBackup,
  validateBackup,
  validateCommand,
} from "@timoza/core";
import type { Snapshot, TaskInput } from "@timoza/types";
import { v4 } from "uuid";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input: TaskInput = {
  title: "Networks syllabus",
  description: "OSPF, NAT, PAT\n".repeat(300),
  categoryId: null,
  priority: "high",
  deadline: "2027-01-01T00:00:00Z",
  timezone: "Asia/Dhaka",
  labels: [],
  reminderMinutes: [],
  checklist: [{ id: v4(), text: "Review OSPF", done: false }],
};
describe("sticky desk domain and compatibility", () => {
  it("upgrades old snapshots without replacing UUIDs, data, outbox or schema version", () => {
    const original = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
    });
    const legacy = JSON.parse(JSON.stringify(original));
    delete legacy.data.workspaces;
    delete legacy.data.task_cards;
    const next = normalizeSnapshot(legacy as Snapshot);
    expect(next.schemaVersion).toBe(1);
    expect(next.data.tasks).toEqual(original.data.tasks);
    expect(next.operations).toEqual(original.operations);
    expect(next.data.workspaces).toEqual([]);
    expect(next.data.task_cards).toEqual([]);
  });
  it("keeps independent sizes, assignments, modes and closed-state without removing tasks", () => {
    let state = applyCommand(emptySnapshot(uid), {
      type: "workspace",
      name: "University Tasks",
    });
    const workspaceId = state.data.workspaces[0].id;
    state = applyCommand(state, { type: "createTask", input, workspaceId });
    state = applyCommand(state, {
      type: "createTask",
      input: { ...input, title: "Second note" },
      workspaceId,
    });
    const [first, second] = state.data.task_cards;
    state = applyCommand(state, {
      type: "taskCard",
      taskId: first.taskId,
      layout: {
        width: 444,
        height: 550,
        mode: "expanded",
        x: 20,
        y: 40,
        closed: true,
      },
    });
    state = applyCommand(state, {
      type: "workspace",
      id: workspaceId,
      layout: { closed: true, minimized: true },
      name: "Exam Preparation",
    });
    expect(state.data.tasks).toHaveLength(2);
    expect(state.data.tasks[0].description).toBe(input.description);
    expect(state.data.task_cards.find((c) => c.id === second.id)).toEqual(
      second,
    );
    expect(state.data.task_cards[0].layout).toMatchObject({
      width: 444,
      height: 550,
      mode: "expanded",
      closed: true,
    });
    state = applyCommand(state, {
      type: "workspace",
      id: workspaceId,
      layout: { closed: false, minimized: false },
    });
    expect(state.data.workspaces[0].name).toBe("Exam Preparation");
    expect(
      state.data.task_cards.every((c) => c.workspaceId === workspaceId),
    ).toBe(true);
  });
  it("checks checklist items without completing overdue tasks and preserves permanent history", () => {
    let state = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input: { ...input, deadline: "2020-01-01T00:00:00Z" },
    });
    const task = state.data.tasks[0];
    state = applyCommand(state, {
      type: "checkItem",
      taskId: task.id,
      itemId: task.checklist![0].id,
      done: true,
    });
    state = applyCommand(state, { type: "maintain" });
    expect(state.data.tasks[0].status).toBe("open");
    expect(state.data.tasks[0].checklist![0].done).toBe(true);
    expect(state.data.task_events.some((e) => e.kind === "overdue")).toBe(true);
    expect(
      state.data.task_events.some(
        (e) => e.detail === "Checklist item completed",
      ),
    ).toBe(true);
  });
  it("validates geometry and parent references at the command boundary", () => {
    expect(() =>
      validateCommand({ type: "workspace", layout: { width: Infinity } }),
    ).toThrow();
    expect(() =>
      validateCommand({ type: "workspace", layout: { width: 20 } }),
    ).toThrow();
    let state = applyCommand(emptySnapshot(uid), { type: "createTask", input });
    expect(() =>
      applyCommand(state, {
        type: "taskCard",
        taskId: state.data.tasks[0].id,
        workspaceId: v4(),
      }),
    ).toThrow("Workspace not found");
    expect(() =>
      applyCommand(state, { type: "workspace", id: v4(), name: "Spoof" }),
    ).toThrow();
  });
  it("round-trips new workspace backups and validates legacy version-one checksums", async () => {
    const state = applyCommand(emptySnapshot(uid), {
      type: "workspace",
      name: "Research",
    });
    const newBackup = await exportBackup(state);
    expect((await validateBackup(newBackup, uid)).data.workspaces[0].name).toBe(
      "Research",
    );
    const legacy = structuredClone(state) as Snapshot;
    delete (legacy.data as Partial<Snapshot["data"]>).workspaces;
    delete (legacy.data as Partial<Snapshot["data"]>).task_cards;
    const legacyBackup = await exportBackup(legacy);
    const validated = await validateBackup(legacyBackup, uid);
    expect(validated.data.workspaces).toEqual([]);
    expect(validated.data.tasks).toEqual(state.data.tasks);
    expect(() => applyCommand(emptySnapshot(uid), { type: "restore", data: legacy.data })).not.toThrow();
  });
});
