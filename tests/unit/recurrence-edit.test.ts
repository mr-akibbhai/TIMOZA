import { describe, it, expect, vi, afterEach } from "vitest";
import { emptySnapshot, applyCommand } from "@timoza/core";
import type { TaskInput, Recurrence } from "@timoza/types";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const input: TaskInput = {
  title: "Read a paper",
  description: "",
  categoryId: null,
  priority: "medium",
  deadline: "2026-11-25T04:00:00Z",
  timezone: "Asia/Dhaka",
  labels: [],
  reminderMinutes: [60],
};
const rule: Recurrence = {
  frequency: "daily",
  interval: 1,
  start: input.deadline,
  end: "2026-11-30T23:59:00Z",
  weekdays: [],
  monthDay: 25,
  exceptions: [],
  timezone: input.timezone,
};
afterEach(() => vi.useRealTimers());
describe("recurring series edits", () => {
  it("changes future intervals while preserving earlier occurrences and cancelled history", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T00:00:00Z"));
    let s = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
      recurrence: rule,
    });
    const anchor = s.data.tasks[2];
    s = applyCommand(s, {
      type: "editTask",
      id: anchor.id,
      input: { ...input, deadline: anchor.deadline, title: "Read two papers" },
      scope: "future",
      rule: { ...rule, interval: 2 },
    });
    expect(
      s.data.tasks.find((t) => t.occurrenceKey === "2026-11-25")?.title,
    ).toBe("Read a paper");
    expect(
      s.data.tasks.find((t) => t.occurrenceKey === "2026-11-28")?.status,
    ).toBe("cancelled");
    expect(
      s.data.tasks.find((t) => t.occurrenceKey === "2026-11-29")?.status,
    ).toBe("open");
    expect(
      s.data.task_events.some((e) => e.detail.includes("schedule change")),
    ).toBe(true);
    const count = s.data.tasks.length;
    s = applyCommand(s, { type: "maintain", now: "2026-11-26T00:00:00Z" });
    expect(s.data.tasks).toHaveLength(count);
  });
  it("reactivates schedule-suppressed occurrences when the schedule expands again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T00:00:00Z"));
    let s = applyCommand(emptySnapshot(uid), {
      type: "createTask",
      input,
      recurrence: rule,
    });
    const id = s.data.tasks[0].id;
    s = applyCommand(s, {
      type: "editTask",
      id,
      input,
      scope: "series",
      rule: { ...rule, interval: 2 },
    });
    expect(
      s.data.tasks.find((t) => t.occurrenceKey === "2026-11-26")?.status,
    ).toBe("cancelled");
    s = applyCommand(s, { type: "editTask", id, input, scope: "series", rule });
    expect(
      s.data.tasks.find((t) => t.occurrenceKey === "2026-11-26")?.status,
    ).toBe("open");
  });
  it("honors a manually dismissed reminder during unrelated edits", () => {
    let s = applyCommand(emptySnapshot(uid), { type: "createTask", input });
    const reminder = s.data.reminders[0];
    s = applyCommand(s, {
      type: "reminder",
      id: reminder.id,
      action: "dismiss",
    });
    s = applyCommand(s, {
      type: "editTask",
      id: s.data.tasks[0].id,
      input: { ...input, title: "Only a title change" },
    });
    expect(
      s.data.reminders.find((r) => r.id === reminder.id)?.dismissedAt,
    ).toBeTruthy();
  });
});
