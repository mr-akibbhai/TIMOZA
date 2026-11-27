import { Temporal } from "@js-temporal/polyfill";
import { v5 } from "uuid";
import type { Task, RecurringSeries } from "@timoza/types";
import { dateKey } from "@timoza/utils";
export function countdown(deadline: string, now = Date.now()) {
  const ms = new Date(deadline).getTime() - now;
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
    overdue: ms <= 0,
    total,
  };
}
export function taskState(task: Task, now = Date.now()) {
  if (task.status !== "open") return task.status;
  const delta = Date.parse(task.deadline) - now;
  return delta <= 0 ? "overdue" : delta <= 86400000 ? "due soon" : "upcoming";
}
export function occurrences(
  series: RecurringSeries,
  until: string,
  limit = 500,
): Array<{ id: string; key: string; deadline: string }> {
  const rule = series.rule;
  const start = Temporal.Instant.from(rule.start).toZonedDateTimeISO(
    rule.timezone,
  );
  const end = Temporal.Instant.from(
    rule.end && Date.parse(rule.end) < Date.parse(until) ? rule.end : until,
  );
  let day = series.generatedThrough
    ? Temporal.PlainDate.from(series.generatedThrough).add({ days: 1 })
    : start.toPlainDate();
  const out: Array<{ id: string; key: string; deadline: string }> = [];
  for (
    let guard = 0;
    guard < 36600 && out.length < limit;
    guard++, day = day.add({ days: 1 })
  ) {
    const dt = day.toZonedDateTime({
      timeZone: rule.timezone,
      plainTime: start.toPlainTime(),
    });
    if (Temporal.Instant.compare(dt.toInstant(), end) > 0) break;
    const distance = start.toPlainDate().until(day).days;
    const weekStart = start
      .toPlainDate()
      .subtract({ days: start.dayOfWeek - 1 });
    const weeks = Math.floor(weekStart.until(day).days / 7);
    const months = (day.year - start.year) * 12 + day.month - start.month;
    const match =
      rule.frequency === "weekly"
        ? weeks % rule.interval === 0 &&
          (rule.weekdays.length ? rule.weekdays : [start.dayOfWeek]).includes(
            day.dayOfWeek,
          )
        : rule.frequency === "monthly"
          ? months % rule.interval === 0 &&
            day.day === Math.min(rule.monthDay, day.daysInMonth)
          : distance % rule.interval === 0;
    const key = day.toString();
    if (
      match &&
      distance >= 0 &&
      !rule.exceptions.includes(key) &&
      Temporal.Instant.compare(dt.toInstant(), start.toInstant()) >= 0
    )
      out.push({
        id: v5(key, series.id),
        key,
        deadline: dt.toInstant().toString(),
      });
  }
  return out;
}
export function statistics(
  tasks: Task[],
  timezone: string,
  now = Date.now(),
  days = 7,
) {
  const visible = tasks.filter((t) => !t.deletedAt);
  const today = dateKey(now, timezone);
  const end = Temporal.PlainDate.from(today);
  const start = end.subtract({ days: days - 1 });
  const inRange = (iso: string | null) =>
    !!iso &&
    dateKey(iso, timezone) >= start.toString() &&
    dateKey(iso, timezone) <= today;
  const completed = visible.filter(
    (t) => t.status === "completed" && inRange(t.completedAt),
  );
  const trend = Array.from({ length: days }, (_, i) => {
    const day = start.add({ days: i }).toString();
    return {
      date: day,
      created: visible.filter((t) => dateKey(t.createdAt, timezone) === day)
        .length,
      completed: completed.filter(
        (t) => dateKey(t.completedAt!, timezone) === day,
      ).length,
    };
  });
  const eligible = visible.filter((t) => t.status !== "cancelled");
  return {
    total: visible.length,
    completed: visible.filter((t) => t.status === "completed").length,
    upcoming: visible.filter(
      (t) => t.status === "open" && Date.parse(t.deadline) > now,
    ).length,
    overdue: visible.filter((t) => taskState(t, now) === "overdue").length,
    today: visible.filter((t) => dateKey(t.deadline, timezone) === today)
      .length,
    rate: eligible.length
      ? Math.round(
          (eligible.filter((t) => t.status === "completed").length /
            eligible.length) *
            100,
        )
      : 0,
    rangeCompleted: completed.length,
    trend,
    start: start.toString(),
    end: today,
  };
}
