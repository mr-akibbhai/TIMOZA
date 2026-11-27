import {
  applyCommand,
  countdown,
  emptySnapshot,
  exportBackup,
  occurrences,
  statistics,
  taskState,
  validateBackup,
} from "@timoza/core";
import { dueReminders } from "@timoza/notifications";
import type { Recurrence, RecurringSeries, TaskInput } from "@timoza/types";
import { dateKey, fromLocalInput, toLocalInput } from "@timoza/utils";
import { v4 } from "uuid";
import { afterEach, describe, expect, it, vi } from "vitest";
const uid = "71663ba0-b201-469f-8be1-8addb30bc32e";
const now = "2026-11-25T06:00:00.000Z";
const input: TaskInput = {
  title: "A real test task",
  description: "Details",
  categoryId: null,
  priority: "high",
  deadline: "2026-11-26T08:30:00.000Z",
  timezone: "Asia/Dhaka",
  labels: ["test"],
  reminderMinutes: [60, 10],
};
const create = () =>
  applyCommand(emptySnapshot(uid, now), { type: "createTask", input });
afterEach(() => vi.useRealTimers());
describe("absolute countdown", () => {
  it("splits the absolute difference into days, hours, minutes, seconds", () =>
    expect(countdown("2026-11-27T08:32:45Z", Date.parse(now))).toMatchObject({
      days: 2,
      hours: 2,
      minutes: 32,
      seconds: 45,
      overdue: false,
    }));
  it("never renders negative remaining units", () =>
    expect(countdown("2020-01-01T00:00:00Z", Date.parse(now))).toMatchObject({
      total: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      overdue: true,
    }));
  it("expires at the exact deadline", () =>
    expect(countdown(now, Date.parse(now)).overdue).toBe(true));
  it("recovers after sleep without accumulating interval drift", () => {
    const d = "2026-11-25T07:00:00Z";
    expect(countdown(d, Date.parse(now)).total).toBe(3600);
    expect(countdown(d, Date.parse(now) + 5400000).overdue).toBe(true);
  });
});
describe("timezones", () => {
  it("stores Dhaka wall time as UTC", () =>
    expect(fromLocalInput("2026-11-25T12:00", "Asia/Dhaka")).toBe(
      "2026-11-25T06:00:00Z",
    ));
  it("edits a UTC deadline in its own zone", () =>
    expect(toLocalInput("2026-11-25T06:00:00Z", "Asia/Dhaka")).toBe(
      "2026-11-25T12:00",
    ));
  it("handles local calendar days across midnight", () =>
    expect(dateKey("2026-11-25T20:00:00Z", "Asia/Dhaka")).toBe("2026-11-26"));
  it("rejects nonexistent daylight saving wall time", () =>
    expect(() =>
      fromLocalInput("2026-03-08T02:30", "America/New_York"),
    ).toThrow());
  it("rejects ambiguous daylight saving wall time", () =>
    expect(() =>
      fromLocalInput("2026-11-01T01:30", "America/New_York"),
    ).toThrow());
});
describe("task lifecycle and immutable history", () => {
  it("creates a versioned task, event and reminder queue atomically", () => {
    const s = create();
    expect(s.data.tasks).toHaveLength(1);
    expect(s.data.task_events[0].kind).toBe("created");
    expect(s.data.reminders).toHaveLength(3);
    expect(
      s.operations.some((o) => o.entity === "tasks" && o.baseVersion === 0),
    ).toBe(true);
  });
  it("expires without completing or deleting a task", () => {
    let s = create();
    s = applyCommand(s, { type: "maintain", now: "2026-11-27T00:00:00Z" });
    expect(s.data.tasks[0].status).toBe("open");
    expect(s.data.tasks[0].deletedAt).toBeNull();
    expect(taskState(s.data.tasks[0], Date.parse("2026-11-27T00:00:00Z"))).toBe(
      "overdue",
    );
    expect(s.data.task_events.filter((e) => e.kind === "overdue")).toHaveLength(
      1,
    );
    s = applyCommand(s, { type: "maintain", now: "2026-11-28T00:00:00Z" });
    expect(s.data.task_events.filter((e) => e.kind === "overdue")).toHaveLength(
      1,
    );
  });
  it("records completion time and can reopen", () => {
    let s = create();
    const id = s.data.tasks[0].id;
    s = applyCommand(s, { type: "taskAction", id, action: "complete" });
    expect(s.data.tasks[0].completedAt).toBeTruthy();
    expect(s.data.task_events.at(-1)?.kind).toBe("completed");
    s = applyCommand(s, { type: "taskAction", id, action: "reopen" });
    expect(s.data.tasks[0].completedAt).toBeNull();
    expect(s.data.tasks[0].status).toBe("open");
    expect(s.data.task_events).toHaveLength(3);
  });
  it("preserves events when a task is deleted", () => {
    const s = create();
    const next = applyCommand(s, {
      type: "taskAction",
      id: s.data.tasks[0].id,
      action: "delete",
    });
    expect(next.data.tasks[0].deletedAt).toBeTruthy();
    expect(next.data.task_events.map((e) => e.kind)).toEqual([
      "created",
      "deleted",
    ]);
    expect(s.data.tasks[0].deletedAt).toBeNull();
  });
  it("records separate deadline, category and priority changes", () => {
    let s = create();
    s = applyCommand(s, {
      type: "editTask",
      id: s.data.tasks[0].id,
      input: {
        ...input,
        priority: "critical",
        categoryId: s.data.categories[0].id,
        deadline: "2026-12-01T00:00:00Z",
      },
    });
    expect(s.data.task_events.map((e) => e.kind)).toEqual([
      "created",
      "rescheduled",
      "priority_changed",
      "category_changed",
    ]);
  });
  it("does not mutate the previous snapshot", () => {
    const s = emptySnapshot(uid, now);
    const before = JSON.stringify(s);
    applyCommand(s, { type: "createTask", input });
    expect(JSON.stringify(s)).toBe(before);
  });
  it("validates foreign categories and blank task titles", () => {
    const s = emptySnapshot(uid, now);
    expect(() =>
      applyCommand(s, {
        type: "createTask",
        input: { ...input, categoryId: v4() },
      }),
    ).toThrow("Unknown category");
    expect(() =>
      applyCommand(s, { type: "createTask", input: { ...input, title: " " } }),
    ).toThrow();
  });
  it("does not accept an ownership change in settings", () => {
    const s = emptySnapshot(uid, now);
    const next = applyCommand(s, {
      type: "settings",
      patch: { userId: v4(), theme: "light" } as never,
    });
    expect(next.data.user_settings[0].userId).toBe(uid);
    expect(next.data.user_settings[0].theme).toBe("light");
  });
});
function series(rule: Partial<Recurrence> = {}): RecurringSeries {
  return {
    id: "ea06b6fc-aa84-470a-85c0-a3655e55ddce",
    userId: uid,
    version: 1,
    createdAt: now,
    updatedAt: now,
    active: true,
    generatedThrough: null,
    template: input,
    rule: {
      frequency: "daily",
      interval: 1,
      start: "2026-01-31T04:00:00Z",
      end: null,
      timezone: "Asia/Dhaka",
      weekdays: [],
      monthDay: 31,
      exceptions: [],
      ...rule,
    },
  };
}
describe("recurrence", () => {
  it("clamps monthly day 31 to February month end", () =>
    expect(
      occurrences(series({ frequency: "monthly" }), "2026-04-01T00:00:00Z").map(
        (o) => o.key,
      ),
    ).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]));
  it("uses selected weekdays and skips exceptions", () => {
    const s = series({
      frequency: "weekly",
      start: "2026-11-23T04:00:00Z",
      weekdays: [1, 3],
      exceptions: ["2026-11-25"],
    });
    expect(occurrences(s, "2026-12-03T00:00:00Z").map((o) => o.key)).toEqual([
      "2026-11-23",
      "2026-11-30",
      "2026-12-02",
    ]);
  });
  it("supports custom intervals and inclusive end dates", () => {
    const s = series({
      frequency: "custom",
      interval: 3,
      start: "2026-11-01T04:00:00Z",
      end: "2026-11-07T04:00:00Z",
    });
    expect(occurrences(s, "2026-12-01T00:00:00Z").map((o) => o.key)).toEqual([
      "2026-11-01",
      "2026-11-04",
      "2026-11-07",
    ]);
  });
  it("keeps local time across daylight saving transitions", () => {
    const s = series({
      start: "2026-03-07T14:00:00Z",
      timezone: "America/New_York",
    });
    const values = occurrences(s, "2026-03-10T00:00:00Z");
    expect(values.map((o) => o.deadline)).toEqual([
      "2026-03-07T14:00:00Z",
      "2026-03-08T13:00:00Z",
      "2026-03-09T13:00:00Z",
    ]);
  });
  it("generates stable IDs on every device", () =>
    expect(occurrences(series(), "2026-02-02T00:00:00Z")).toEqual(
      occurrences(series(), "2026-02-02T00:00:00Z"),
    ));
  it("catches missed occurrences after offline periods without duplicates", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));
    let s = applyCommand(emptySnapshot(uid, now), {
      type: "createTask",
      input,
      recurrence: series({
        start: "2026-11-01T04:00:00Z",
        end: "2026-12-01T04:00:00Z",
      }).rule,
    });
    const ids = s.data.tasks.map((t) => t.id);
    expect(ids.length).toBe(31);
    s = applyCommand(s, { type: "maintain", now: "2026-12-02T04:00:00Z" });
    expect(s.data.tasks.map((t) => t.id)).toEqual(ids);
  });
});
describe("reminders and statistics", () => {
  it("calculates configurable reminders from absolute deadlines", () => {
    const s = create();
    expect(
      s.data.reminders
        .filter((r) => r.kind === "before")
        .map((r) => r.scheduledAt),
    ).toEqual(["2026-11-26T07:30:00.000Z", "2026-11-26T08:20:00.000Z"]);
    expect(dueReminders(s, Date.parse("2026-11-26T07:45:00Z"))).toHaveLength(1);
  });
  it("snoozes and dismisses persistently", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-26T08:25:00Z"));
    let s = create();
    const id = s.data.reminders[0].id;
    s = applyCommand(s, {
      type: "reminder",
      id,
      action: "snooze",
      minutes: 30,
    });
    expect(s.data.reminders[0].snoozedUntil).toBe("2026-11-26T08:55:00.000Z");
    s = applyCommand(s, { type: "reminder", id, action: "dismiss" });
    expect(
      dueReminders(s, Date.parse("2026-11-26T09:00:00Z")).some(
        (r) => r.id === id,
      ),
    ).toBe(false);
  });
  it("never reminds about a completed task", () => {
    let s = create();
    s = applyCommand(s, {
      type: "taskAction",
      id: s.data.tasks[0].id,
      action: "complete",
    });
    expect(dueReminders(s, Date.parse("2026-12-01T00:00:00Z"))).toHaveLength(0);
  });
  it("reports defined counts rather than a fabricated productivity score", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));
    let s = create();
    s = applyCommand(s, {
      type: "taskAction",
      id: s.data.tasks[0].id,
      action: "complete",
    });
    const stats = statistics(s.data.tasks, "Asia/Dhaka", Date.parse(now), 7);
    expect(stats.completed).toBe(1);
    expect(stats.rate).toBe(100);
    expect(stats.rangeCompleted).toBe(1);
    expect(stats.trend.at(-1)?.completed).toBe(1);
    expect(stats.start).toBe("2026-11-19");
  });
});
describe("backup integrity", () => {
  it("round trips every domain record and timezone", async () => {
    const s = create();
    const text = await exportBackup(s);
    const preview = await validateBackup(text, uid);
    expect(preview.data.tasks).toEqual(s.data.tasks);
    expect(preview.counts.task_events).toBe(1);
  });
  it("validates even an untouched workspace with default category field order", async () => {
    const s = emptySnapshot(uid, now);
    expect(
      (await validateBackup(await exportBackup(s), uid)).counts.categories,
    ).toBe(7);
  });
  it("rejects modified payloads", async () => {
    const json = JSON.parse(await exportBackup(create()));
    json.data.tasks[0].title = "tampered";
    await expect(validateBackup(JSON.stringify(json), uid)).rejects.toThrow(
      "integrity",
    );
  });
  it("rejects another account and malformed imports", async () => {
    await expect(
      validateBackup(await exportBackup(create()), v4()),
    ).rejects.toThrow("different workspace");
    await expect(validateBackup("{oops}", uid)).rejects.toThrow();
  });
  it("merges backups without duplicating existing IDs", async () => {
    const s = create();
    const next = applyCommand(s, {
      type: "restore",
      data: (await validateBackup(await exportBackup(s), uid)).data,
    });
    expect(next.data.tasks).toHaveLength(1);
    expect(next.data.task_events).toHaveLength(1);
  });
});
