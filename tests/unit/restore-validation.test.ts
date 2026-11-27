import { describe, it, expect } from "vitest";
import { applyCommand, emptySnapshot } from "@timoza/core";
import { v4 } from "uuid";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input = {
  title: "Preserve me",
  description: "",
  categoryId: null,
  priority: "medium" as const,
  deadline: "2027-01-01T00:00:00Z",
  timezone: "Asia/Dhaka",
  labels: [],
  reminderMinutes: [],
};
describe("restore validation at the repository command boundary", () => {
  it("rejects broken references without changing existing records or queue", () => {
    const current = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
    });
    const before = structuredClone(current);
    const imported = structuredClone(current.data);
    imported.tasks[0].categoryId = v4();
    expect(() =>
      applyCommand(current, { type: "restore", data: imported }),
    ).toThrow("broken task reference");
    expect(current).toEqual(before);
  });
  it("rejects a backup with no workspace settings", () => {
    const current = emptySnapshot(uid),
      data = structuredClone(current.data);
    data.user_settings = [];
    expect(() => applyCommand(current, { type: "restore", data })).toThrow(
      "exactly one",
    );
  });
  it("rejects duplicate recurring occurrence identities even when task UUIDs differ", () => {
    const current = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
      recurrence: {
        frequency: "daily",
        interval: 1,
        start: input.deadline,
        end: input.deadline,
        timezone: "Asia/Dhaka",
        weekdays: [],
        monthDay: 1,
        exceptions: [],
      },
    });
    const data = structuredClone(current.data);
    data.tasks.push({ ...data.tasks[0], id: v4() });
    expect(() =>
      applyCommand(emptySnapshot(uid), { type: "restore", data }),
    ).toThrow("duplicate occurrences");
  });
  it("rejects completed records without the user's completion timestamp", () => {
    const current = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
    });
    const data = structuredClone(current.data);
    data.tasks[0].status = "completed";
    expect(() => applyCommand(current, { type: "restore", data })).toThrow(
      "completion timestamp",
    );
  });
});
