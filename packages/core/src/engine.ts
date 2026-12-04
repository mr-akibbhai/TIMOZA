import { Temporal } from "@js-temporal/polyfill";
import {
  documentSchemas,
  entities,
  recurrenceSchema,
  settingsSchema,
  taskInputSchema,
  layoutSchema,
  workspaceSchema,
  taskCardSchema,
  type Base,
  type Command,
  type Document,
  type Entity,
  type RecurringSeries,
  type Snapshot,
  type Task,
  type TaskEvent,
  type TaskInput,
} from "@timoza/types";
import { v4, v5 } from "uuid";
import { z } from "zod";
import { validateWorkspaceData } from "./backup";
import { occurrences, taskState } from "./time";
import { expiryEventId, needsExpiryCompletion } from "./expiry";
const namespace = "66c01462-4495-48ac-b27d-0d8bff36873c";
export const defaultNoteLayout = {
  x: 0,
  y: 0,
  width: 320,
  height: 280,
  mode: "normal" as const,
  minimized: false,
  closed: false,
};
// Additive in-memory upgrade: retain the store name, snapshot version, IDs and outbox.
export function normalizeSnapshot(s: Snapshot): Snapshot {
  return {
    ...s,
    hiddenHistoryIds: z.array(z.uuid()).safeParse(s.hiddenHistoryIds).data ?? [],
    data: {
      ...s.data,
      workspaces: s.data.workspaces ?? [],
      task_cards: s.data.task_cards ?? [],
    },
  };
}
export function emptySnapshot(
  userId: string,
  now = new Date().toISOString(),
): Snapshot {
  z.uuid().parse(userId);
  const data = Object.fromEntries(
    entities.map((e) => [e, []]),
  ) as unknown as Snapshot["data"];
  const s: Snapshot = {
    schemaVersion: 1,
    hiddenHistoryIds: [],
    userId,
    revision: 0,
    data,
    operations: [],
    conflicts: [],
    lastSyncedAt: null,
  };
  const base = (id: string): Base => ({
    id,
    userId,
    createdAt: now,
    updatedAt: now,
    version: 1,
  });
  for (const [i, name] of [
    "University",
    "Research",
    "Programming",
    "Projects",
    "Personal",
    "Meetings",
    "Other",
  ].entries())
    data.categories.push({
      ...base(v5(`${userId}:${name}`, namespace)),
      name,
      color: [
        "#91b8ff",
        "#be9cfb",
        "#69cbb1",
        "#edbd77",
        "#f49bbb",
        "#84c8db",
        "#9aa4af",
      ][i],
    });
  data.user_settings.push({
    ...base(userId),
    theme: "dark",
    accent: "mint",
    timezone: "Asia/Dhaka",
    hour24: true,
    dateFormat: "medium",
    weekStart: 1,
    notifications: false,
    sound: false,
    snoozeMinutes: 10,
    widget: { expanded: false, alwaysOnTop: true, opacity: 1, startup: false },
  });
  for (const entity of ["categories", "user_settings"] as const)
    for (const record of data[entity]) queue(s, entity, record, 0, now);
  return s;
}
function queue(
  s: Snapshot,
  entity: Entity,
  record: Document,
  baseVersion: number,
  now: string,
) {
  s.operations.push({
    id: v4(),
    entity,
    recordId: record.id,
    record: structuredClone(record),
    baseVersion,
    createdAt: now,
    attempts: 0,
  });
}
function save(s: Snapshot, entity: Entity, record: Document, now: string) {
  const parsed = documentSchemas[entity].parse(record) as Document;
  if (parsed.userId !== s.userId) throw Error("Record ownership mismatch");
  const arr = s.data[entity] as Document[];
  const index = arr.findIndex((d) => d.id === parsed.id);
  const before = index < 0 ? null : arr[index];
  const updated = documentSchemas[entity].parse({
    ...parsed,
    version: (before?.version ?? 0) + 1,
    updatedAt: now,
  }) as Document;
  if (index < 0) arr.push(updated);
  else arr[index] = updated;
  // A conflict can remain open while the user continues editing offline.
  // Keep the recoverable draft current instead of resolving to its old copy.
  const conflict = s.conflicts.find(
    (c) => c.entity === entity && c.recordId === updated.id,
  );
  if (conflict) conflict.local = structuredClone(updated);
  queue(s, entity, updated, before?.version ?? 0, now);
  return updated;
}
function event(
  s: Snapshot,
  task: Task,
  kind: TaskEvent["kind"],
  detail: string,
  now: string,
  id = v4(),
) {
  const workspaceId = s.data.task_cards.find((c) => c.taskId === task.id)?.workspaceId ?? null;
  const workspace = s.data.workspaces.find((w) => w.id === workspaceId);
  save(
    s,
    "task_events",
    {
      id,
      userId: s.userId,
      version: 1,
      createdAt: now,
      updatedAt: now,
      taskId: task.id,
      title: task.title,
      kind,
      detail,
      context: {
        description: task.description,
        deadline: task.deadline,
        timezone: task.timezone,
        status: task.status,
        completedAt: task.completedAt,
        workspaceId,
        workspaceName: workspace?.name ?? null,
      },
    },
    now,
  );
}
function taskById(s: Snapshot, id: string) {
  const t = s.data.tasks.find((t) => t.id === id);
  if (!t) throw Error("Task not found");
  return t;
}
function reminders(s: Snapshot, task: Task, now: string) {
  const eligible = task.status === "open" && !task.deletedAt && !task.archived;
  const minutesList = [...new Set([...task.reminderMinutes, 0])];
  const key = (minutes: number) =>
    v5(
      minutes === 0
        ? `overdue:${task.deadline}`
        : `${task.deadline}:${minutes}`,
      task.id,
    );
  const desired = new Set(eligible ? minutesList.map(key) : []);
  for (const r of s.data.reminders.filter(
    (r) =>
      r.taskId === task.id &&
      !r.deliveredAt &&
      !r.dismissedAt &&
      !desired.has(r.id),
  ))
    save(
      s,
      "reminders",
      { ...r, dismissedAt: now, suppressedByTask: true },
      now,
    );
  if (!eligible) return;
  // A deadline alert exists before expiration, so the server can deliver it
  // even when no browser or desktop process is open.
  for (const minutes of minutesList) {
    const scheduledAt = new Date(
      Date.parse(task.deadline) - minutes * 60000,
    ).toISOString();
    const id = v5(
      minutes === 0
        ? `overdue:${task.deadline}`
        : `${task.deadline}:${minutes}`,
      task.id,
    );
    if (!s.data.reminders.some((r) => r.id === id))
      save(
        s,
        "reminders",
        {
          id,
          userId: s.userId,
          version: 1,
          createdAt: now,
          updatedAt: now,
          taskId: task.id,
          scheduledAt,
          deliveredAt: null,
          dismissedAt: null,
          snoozedUntil: null,
          kind: minutes === 0 ? "overdue" : "before",
        },
        now,
      );
    else {
      const r = s.data.reminders.find((r) => r.id === id)!;
      if (r.suppressedByTask && !r.deliveredAt)
        save(
          s,
          "reminders",
          { ...r, dismissedAt: null, suppressedByTask: false },
          now,
        );
    }
  }
}
function seriesWorkspace(s: Snapshot, seriesId: string) {
  const ids = new Set(s.data.tasks.filter((t) => t.seriesId === seriesId).map((t) => t.id));
  const available = new Set(s.data.workspaces.filter((w) => !w.layout.closed).map((w) => w.id));
  const counts = new Map<string, number>();
  for (const card of s.data.task_cards) {
    if (!ids.has(card.taskId)) continue;
    const key = card.workspaceId && available.has(card.workspaceId) ? card.workspaceId : "";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // A single moved occurrence must not move the rest of a series. UUID tie-break
  // keeps future assignment deterministic across differently ordered clients.
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
}
function addTask(
  s: Snapshot,
  input: TaskInput,
  now: string,
  extra: Partial<Task> = {},
  workspaceId?: string | null,
) {
  input = taskInputSchema.parse(input);
  if (
    input.categoryId &&
    !s.data.categories.some((c) => c.id === input.categoryId)
  )
    throw Error("Unknown category");
  const task = save(
    s,
    "tasks",
    {
      ...input,
      id: v4(),
      userId: s.userId,
      version: 1,
      status: "open",
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
      archived: false,
      seriesId: null,
      occurrenceKey: null,
      overdueRecordedFor: null,
      ...extra,
    },
    now,
  ) as Task;
  const inherited = extra.seriesId ? seriesWorkspace(s, extra.seriesId) : null;
  saveCard(s, task.id, { workspaceId: workspaceId === undefined ? inherited : workspaceId }, now);
  event(s, task, "created", "Task created", now);
  reminders(s, task, now);
  return task;
}
function saveCard(
  s: Snapshot,
  taskId: string,
  patch: {
    workspaceId?: string | null;
    layout?:
      | Partial<typeof defaultNoteLayout>
      | Partial<import("@timoza/types").NoteLayout>;
    alwaysOnTop?: boolean;
  },
  now: string,
) {
  taskById(s, taskId);
  const prior = s.data.task_cards.find((c) => c.taskId === taskId);
  const workspaceId =
    patch.workspaceId === undefined
      ? (prior?.workspaceId ?? null)
      : patch.workspaceId;
  if (workspaceId && !s.data.workspaces.some((w) => w.id === workspaceId))
    throw Error("Workspace not found");
  const count = s.data.task_cards.filter(
    (c) => c.workspaceId === workspaceId && c.taskId !== taskId,
  ).length;
  // The list can hold more tasks than the legacy canvas has vertical space.
  const automaticPosition = { x: (count % 2) * 340, y: Math.min(19800, Math.floor(count / 2) * 300) };
  const base = prior ?? {
    id: taskId,
    taskId,
    userId: s.userId,
    version: 1,
    createdAt: now,
    updatedAt: now,
    workspaceId,
    layout: {
      ...defaultNoteLayout,
      ...automaticPosition,
    },
    alwaysOnTop: false,
  };
  const position =
    prior && prior.workspaceId !== workspaceId && !patch.layout
      ? automaticPosition
      : {};
  return save(
    s,
    "task_cards",
    taskCardSchema.parse({
      ...base,
      ...patch,
      workspaceId,
      layout: { ...base.layout, ...position, ...patch.layout },
    }),
    now,
  );
}
function generate(s: Snapshot, series: RecurringSeries, now: string, workspaceId?: string | null) {
  const until = new Date(Date.parse(now) + 90 * 86400000).toISOString();
  const items = occurrences(series, until);
  for (const o of items) {
    if (!s.data.tasks.some((t) => t.id === o.id))
      addTask(s, { ...series.template, deadline: o.deadline }, now, {
        id: o.id,
        seriesId: series.id,
        occurrenceKey: o.key,
      }, workspaceId);
  }
  const last = items.at(-1)?.key;
  if (last && last !== series.generatedThrough)
    save(s, "recurring_series", { ...series, generatedThrough: last }, now);
}
function reconcileSchedule(
  s: Snapshot,
  series: RecurringSeries,
  from: string | null,
  now: string,
) {
  const desired = occurrences(
    { ...series, generatedThrough: null },
    new Date(Date.parse(now) + 90 * 86400000).toISOString(),
  );
  const byId = new Map(desired.map((o) => [o.id, o]));
  for (const t of [...s.data.tasks].filter(
    (t) =>
      t.seriesId === series.id &&
      !t.deletedAt &&
      (!from || (t.occurrenceKey ?? "") >= from),
  )) {
    const occurrence = byId.get(t.id);
    if (!occurrence && t.status === "open") {
      const updated = save(
        s,
        "tasks",
        {
          ...t,
          status: "cancelled",
          completedAt: null,
          scheduleSuppressed: true,
        },
        now,
      ) as Task;
      event(
        s,
        updated,
        "cancelled",
        "Occurrence removed by a recurring schedule change",
        now,
      );
      reminders(s, updated, now);
    } else if (
      occurrence &&
      (t.scheduleSuppressed ||
        (t.status === "open" && t.deadline !== occurrence.deadline))
    ) {
      const updated = save(
        s,
        "tasks",
        {
          ...t,
          ...series.template,
          deadline: occurrence.deadline,
          status: "open",
          completedAt: null,
          scheduleSuppressed: false,
          overdueRecordedFor: null,
        },
        now,
      ) as Task;
      event(
        s,
        updated,
        t.scheduleSuppressed ? "reopened" : "rescheduled",
        "Recurring schedule updated",
        now,
      );
      reminders(s, updated, now);
    }
  }
  for (const o of desired) {
    if ((!from || o.key >= from) && !s.data.tasks.some((t) => t.id === o.id))
      addTask(s, { ...series.template, deadline: o.deadline }, now, {
        id: o.id,
        seriesId: series.id,
        occurrenceKey: o.key,
      });
  }
  save(
    s,
    "recurring_series",
    {
      ...series,
      generatedThrough: desired.at(-1)?.key ?? series.generatedThrough,
    },
    now,
  );
}
function completeExpiredTask(s: Snapshot, t: Task) {
  const start = s.operations.length;
  // Equal input snapshots produce identical expiry payloads on two devices.
  const effective = new Date(Math.max(Date.parse(t.deadline), Date.parse(t.updatedAt))).toISOString();
  const task = save(s, "tasks", { ...t, status: "completed", completedAt: effective }, effective) as Task;
  event(s, task, "completed", "Automatically marked Done because its deadline passed; this does not confirm real-world completion.", effective, expiryEventId(t));
  reminders(s, task, effective);
  for (const op of s.operations.slice(start)) op.id = v5(`expiry:${t.id}:${t.deadline}:${op.entity}:${op.recordId}:${op.baseVersion}`, namespace);
}
export function applyCommand(original: Snapshot, command: Command): Snapshot {
  const s = normalizeSnapshot(structuredClone(original));
  const now =
    (command.type === "maintain" || command.type === "expireTasks") && command.now
      ? z.iso.datetime({ offset: true }).parse(command.now)
      : new Date().toISOString();
  switch (command.type) {
    case "expireTasks": {
      for (const t of [...s.data.tasks]) {
        if (!needsExpiryCompletion(t, s.data.task_events, Date.parse(now))) continue;
        completeExpiredTask(s, t);
      }
      break;
    }
    case "syllabus": {
      const task = taskById(s, command.id);
      if (task.deletedAt) throw Error("Task is deleted");
      if (task.version !== command.expectedVersion) throw Error("This task changed elsewhere. Your syllabus draft is retained; review the latest task before saving.");
      if (task.description === command.text) break;
      const updated = save(s, "tasks", { ...task, description: command.text }, now) as Task;
      event(s, updated, "updated", "Syllabus updated", now);
      break;
    }
    case "restoreTask": {
      let task = taskById(s, command.id);
      const resuming = task.archived || task.status !== "open";
      if (task.deletedAt) throw Error("Deleted tasks remain in retained history and cannot be restored through Previous Tasks");
      const card = s.data.task_cards.find((c) => c.taskId === task.id);
      // Pulls may return events by UUID, not insertion time. Prefer the latest
      // real context, using retained membership to disambiguate timestamp ties.
      const history = [...s.data.task_events].reverse().filter((e) => e.taskId === task.id && e.context?.workspaceId && s.data.workspaces.some((w) => w.id === e.context!.workspaceId))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
          Number(b.context?.workspaceId === card?.workspaceId) - Number(a.context?.workspaceId === card?.workspaceId) ||
          Number(b.kind === "archived") - Number(a.kind === "archived"));
      const historic = (resuming && history.find((e) => e.kind === "completed" || e.kind === "archived" || e.kind === "cancelled")) || history[0];
      const currentWorkspace = s.data.workspaces.find((w) => w.id === card?.workspaceId);
      const previousWorkspace = s.data.workspaces.find((w) => w.id === historic?.context?.workspaceId);
      let workspace = resuming ? previousWorkspace ?? currentWorkspace : currentWorkspace ?? previousWorkspace;
      if (!workspace) {
        const id = v5(`${s.userId}:recovered-task-note`, namespace);
        workspace = s.data.workspaces.find((w) => w.id === id);
        if (!workspace) workspace = save(s, "workspaces", {
          id, userId: s.userId, version: 1, createdAt: now, updatedAt: now,
          name: "Recovered tasks", color: "mint",
          layout: { ...defaultNoteLayout, width: 440, height: 560 },
        }, now) as Snapshot["data"]["workspaces"][number];
      }
      if (workspace.layout.closed || workspace.layout.minimized) save(s, "workspaces", { ...workspace, layout: { ...workspace.layout, closed: false, minimized: false } }, now);
      if (!card || card.workspaceId !== workspace.id || card.layout.closed)
        saveCard(s, task.id, { workspaceId: workspace.id, layout: { closed: false } }, now);
      if (task.archived) {
        task = save(s, "tasks", { ...task, archived: false }, now) as Task;
        event(s, task, "unarchived", "Task restored from Previous Tasks", now);
      }
      if (task.status !== "open") {
        task = save(s, "tasks", { ...task, status: "open", completedAt: null, overdueRecordedFor: null }, now) as Task;
        event(s, task, "reopened", "Task restored from Previous Tasks", now);
      }
      if (resuming) reminders(s, task, now);
      break;
    }
    case "workspace": {
      const prior = command.id
        ? s.data.workspaces.find((w) => w.id === command.id)
        : undefined;
      if (command.id && !prior) throw Error("Workspace not found");
      const base = prior ?? {
        id: v4(),
        userId: s.userId,
        version: 1,
        createdAt: now,
        updatedAt: now,
        name: "New workspace",
        color: "mint",
        layout: {
          ...defaultNoteLayout,
          width: 680,
          height: 580,
          x: (s.data.workspaces.length % 3) * 48,
          y: s.data.workspaces.length * 48,
        },
      };
      save(
        s,
        "workspaces",
        workspaceSchema.parse({
          ...base,
          name: command.name ?? base.name,
          color: command.color ?? base.color,
          customColor: command.customColor === undefined ? prior?.customColor : command.customColor,
          layout: { ...base.layout, ...command.layout },
        }),
        now,
      );
      break;
    }
    case "taskCard": {
      const before = s.data.task_cards.find((c) => c.taskId === command.taskId)?.workspaceId ?? null;
      saveCard(s, command.taskId, command, now);
      if (command.workspaceId !== undefined && command.workspaceId !== before) {
        const name = (id: string | null) => s.data.workspaces.find((w) => w.id === id)?.name ?? "Inbox";
        event(s, taskById(s, command.taskId), "updated", `Moved from ${name(before)} to ${name(command.workspaceId)}`, now);
      }
      break;
    }
    case "archiveWorkspace": {
      const workspace = s.data.workspaces.find((w) => w.id === command.id);
      if (!workspace) throw Error("Workspace not found");
      if (command.destinationId === command.id) throw Error("Choose a different destination");
      if (command.destinationId && !s.data.workspaces.some((w) => w.id === command.destinationId && !w.layout.closed))
        throw Error("Destination note not found");
      for (const card of s.data.task_cards.filter((c) => c.workspaceId === workspace.id)) {
        saveCard(s, card.taskId, { workspaceId: command.destinationId }, now);
        event(s, taskById(s, card.taskId), "updated", `Moved from ${workspace.name} before archiving note`, now);
      }
      if (!workspace.layout.closed)
        save(s, "workspaces", { ...workspace, layout: { ...workspace.layout, closed: true } }, now);
      break;
    }
    case "historyVisibility": {
      const known = new Set(s.data.task_events.filter((e) => e.userId === s.userId).map((e) => e.id));
      if (command.ids.some((id) => !known.has(id))) throw Error("History entry not found in this account");
      const hidden = new Set(s.hiddenHistoryIds);
      for (const id of command.ids) command.hidden ? hidden.add(id) : hidden.delete(id);
      s.hiddenHistoryIds = [...hidden]; // Device-local view only; never alter audit rows or outbox.
      break;
    }
    case "checkItem": {
      const task = taskById(s, command.taskId);
      if (!task.checklist?.some((i) => i.id === command.itemId))
        throw Error("Checklist item not found");
      const updated = save(
        s,
        "tasks",
        {
          ...task,
          checklist: task.checklist.map((i) =>
            i.id === command.itemId ? { ...i, done: command.done } : i,
          ),
        },
        now,
      ) as Task;
      event(
        s,
        updated,
        "updated",
        command.done ? "Checklist item completed" : "Checklist item reopened",
        now,
      );
      break;
    }
    case "createTask": {
      if (command.workspaceId && !s.data.workspaces.some((w) => w.id === command.workspaceId && !w.layout.closed))
        throw Error("Note is archived or unavailable");
      const input = taskInputSchema.parse(command.input);
      if (command.recurrence) {
        const rule = recurrenceSchema.parse(command.recurrence);
        if (rule.end && Date.parse(rule.end) < Date.parse(rule.start))
          throw Error("Recurrence end must follow start");
        const series = save(
          s,
          "recurring_series",
          {
            id: v4(),
            userId: s.userId,
            version: 1,
            createdAt: now,
            updatedAt: now,
            template: input,
            rule,
            active: true,
            generatedThrough: null,
          },
          now,
        ) as RecurringSeries;
        generate(s, series, now, command.workspaceId);
      } else addTask(s, input, now, {}, command.workspaceId);
      break;
    }
    case "editTask": {
      const old = taskById(s, command.id);
      if (old.deletedAt) throw Error("Task is deleted");
      if (command.expectedVersion !== undefined && command.expectedVersion !== old.version)
        throw Error("This task changed while you were editing. Reopen it to review the latest version.");
      const input = taskInputSchema.parse(command.input);
      if (
        input.categoryId &&
        !s.data.categories.some((c) => c.id === input.categoryId)
      )
        throw Error("Unknown category");
      let targets = [old];
      if (old.seriesId && command.scope && command.scope !== "one") {
        const series = s.data.recurring_series.find(
          (x) => x.id === old.seriesId,
        )!;
        const delta = Date.parse(input.deadline) - Date.parse(old.deadline);
        const start = new Date(
          Date.parse(series.rule.start) + delta,
        ).toISOString();
        const oldStart = Temporal.Instant.from(
          series.rule.start,
        ).toZonedDateTimeISO(series.rule.timezone);
        const newStart = Temporal.Instant.from(start).toZonedDateTimeISO(
          input.timezone,
        );
        const dayShift = newStart.dayOfWeek - oldStart.dayOfWeek;
        save(
          s,
          "recurring_series",
          {
            ...series,
            template: input,
            rule: recurrenceSchema.parse({
              ...series.rule,
              ...command.rule,
              start,
              timezone: input.timezone,
              monthDay: newStart.day,
              weekdays: (command.rule?.weekdays ?? series.rule.weekdays).map(
                (d) => ((d - 1 + dayShift + 7) % 7) + 1,
              ),
            }),
          },
          now,
        );
        targets = s.data.tasks.filter(
          (t) =>
            t.seriesId === old.seriesId &&
            !t.deletedAt &&
            (command.scope === "series" ||
              Date.parse(t.deadline) >= Date.parse(old.deadline)),
        );
      }
      const delta = Date.parse(input.deadline) - Date.parse(old.deadline);
      for (const t of targets) {
        const deadline =
          t.id === old.id
            ? input.deadline
            : new Date(Date.parse(t.deadline) + delta).toISOString();
        const task = save(
          s,
          "tasks",
          {
            ...t,
            ...input,
            deadline,
            overdueRecordedFor:
              t.deadline === deadline ? t.overdueRecordedFor : null,
          },
          now,
        ) as Task;
        const changes: Array<[TaskEvent["kind"], string]> = [];
        if (t.deadline !== deadline)
          changes.push(["rescheduled", `${t.deadline} → ${deadline}`]);
        if (t.priority !== input.priority)
          changes.push([
            "priority_changed",
            `${t.priority} → ${input.priority}`,
          ]);
        if (t.categoryId !== input.categoryId)
          changes.push(["category_changed", "Category changed"]);
        if (!changes.length) changes.push(["updated", "Task details updated"]);
        for (const [kind, detail] of changes) event(s, task, kind, detail, now);
        reminders(s, task, now);
      }
      if (old.seriesId && command.rule && command.scope !== "one") {
        const series = s.data.recurring_series.find(
          (r) => r.id === old.seriesId,
        )!;
        reconcileSchedule(
          s,
          series,
          command.scope === "future" ? old.occurrenceKey : null,
          now,
        );
      }
      break;
    }
    case "taskAction": {
      const t = taskById(s, command.id);
      const action = command.action;
      if ((action === "complete" && t.status === "completed") || (action === "reopen" && t.status === "open") ||
        (action === "archive" && t.archived) || (action === "unarchive" && !t.archived)) break;
      if (action === "complete" && needsExpiryCompletion(t, s.data.task_events, Date.parse(now))) { completeExpiredTask(s, t); break; }
      const changes: Partial<Task> =
        action === "complete"
          ? { status: "completed", completedAt: now }
          : action === "reopen"
            ? { status: "open", completedAt: null, overdueRecordedFor: null }
            : action === "cancel" || action === "skip"
              ? { status: "cancelled", completedAt: null }
              : action === "archive"
                ? { archived: true }
                : action === "unarchive"
                  ? { archived: false }
                  : { deletedAt: now };
      const task = save(s, "tasks", { ...t, ...changes }, now) as Task;
      const kinds = {
        complete: "completed",
        reopen: "reopened",
        cancel: "cancelled",
        skip: "skipped",
        archive: "archived",
        unarchive: "unarchived",
        delete: "deleted",
      } as const;
      event(s, task, kinds[action], `Task ${kinds[action]}`, now);
      reminders(s, task, now);
      if (action === "skip" && task.seriesId && task.occurrenceKey) {
        const series = s.data.recurring_series.find(
          (x) => x.id === task.seriesId,
        )!;
        save(
          s,
          "recurring_series",
          {
            ...series,
            rule: {
              ...series.rule,
              exceptions: [
                ...new Set([...series.rule.exceptions, task.occurrenceKey]),
              ],
            },
          },
          now,
        );
      }
      break;
    }
    case "category":
      save(
        s,
        "categories",
        {
          id: v4(),
          userId: s.userId,
          version: 1,
          createdAt: now,
          updatedAt: now,
          name: command.name.trim(),
          color: command.color,
        },
        now,
      );
      break;
    case "note": {
      if (command.taskId) taskById(s, command.taskId);
      const prior = command.id
        ? s.data.task_notes.find((n) => n.id === command.id)
        : null;
      save(
        s,
        "task_notes",
        {
          id: prior?.id ?? v4(),
          userId: s.userId,
          version: 1,
          createdAt: prior?.createdAt ?? now,
          updatedAt: now,
          taskId: command.taskId,
          text: command.text,
        },
        now,
      );
      if (command.taskId)
        event(
          s,
          taskById(s, command.taskId),
          "note_added",
          "Task note saved",
          now,
        );
      break;
    }
    case "settings": {
      const old = s.data.user_settings[0];
      const patch = settingsSchema
        .omit({
          id: true,
          userId: true,
          version: true,
          createdAt: true,
          updatedAt: true,
        })
        .partial()
        .parse(command.patch);
      save(s, "user_settings", settingsSchema.parse({ ...old, ...patch }), now);
      break;
    }
    case "reminder": {
      const r = s.data.reminders.find((r) => r.id === command.id);
      if (!r) throw Error("Reminder not found");
      const patch =
        command.action === "deliver"
          ? { deliveredAt: now }
          : command.action === "dismiss"
            ? { dismissedAt: now }
            : {
                snoozedUntil: new Date(
                  Date.parse(now) +
                    z
                      .number()
                      .min(1)
                      .max(1440)
                      .parse(command.minutes ?? 10) *
                      60000,
                ).toISOString(),
                deliveredAt: null,
                dismissedAt: null,
              };
      save(s, "reminders", { ...r, ...patch, suppressedByTask: false }, now);
      break;
    }
    case "maintain": {
      for (const series of [...s.data.recurring_series].filter((x) => x.active))
        generate(s, series, now);
      for (const t of [...s.data.tasks]) {
        if (
          !t.deletedAt &&
          taskState(t, Date.parse(now)) === "overdue" &&
          t.overdueRecordedFor !== t.deadline
        ) {
          const updated = save(
            s,
            "tasks",
            { ...t, overdueRecordedFor: t.deadline },
            now,
          ) as Task;
          event(s, updated, "overdue", `Deadline passed: ${t.deadline}`, now);
          const id = v5(`overdue:${t.deadline}`, t.id);
          if (!s.data.reminders.some((r) => r.id === id))
            save(
              s,
              "reminders",
              {
                id,
                userId: s.userId,
                version: 1,
                createdAt: now,
                updatedAt: now,
                taskId: t.id,
                scheduledAt: t.deadline,
                deliveredAt: null,
                dismissedAt: null,
                snoozedUntil: null,
                kind: "overdue",
              },
              now,
            );
        }
      }
      break;
    }
    case "syncAck": {
      const op = s.operations.find((o) => o.id === command.operationId);
      if (op) {
        const remote = documentSchemas[op.entity].parse(
          command.remote,
        ) as Document;
        if (remote.userId !== s.userId || remote.id !== op.recordId)
          throw Error("Cloud record ownership mismatch");
        s.operations = s.operations.filter((o) => o.id !== op.id);
        if (
          !s.operations.some(
            (o) => o.entity === op.entity && o.recordId === op.recordId,
          )
        ) {
          const arr = s.data[op.entity] as Document[];
          const i = arr.findIndex((d) => d.id === op.recordId);
          if (i >= 0) arr[i] = remote;
        }
      }
      break;
    }
    case "syncError": {
      const op = s.operations.find((o) => o.id === command.operationId);
      if (op) {
        op.attempts++;
        op.error = command.error.slice(0, 1000);
      }
      break;
    }
    case "conflict": {
      const op = s.operations.find((o) => o.id === command.operationId);
      if (
        op &&
        !s.conflicts.some(
          (c) => c.entity === op.entity && c.recordId === op.recordId,
        )
      ) {
        if (
          command.remote.userId !== s.userId ||
          command.remote.id !== op.recordId
        )
          throw Error("Cloud record ownership mismatch");
        const local = (s.data[op.entity] as Document[]).find(
          (d) => d.id === op.recordId,
        )!;
        s.conflicts.push({
          id: v4(),
          entity: op.entity,
          recordId: op.recordId,
          local: structuredClone(local),
          remote: documentSchemas[op.entity].parse(command.remote) as Document,
          detectedAt: now,
        });
      }
      break;
    }
    case "pull": {
      for (const entity of entities)
        for (const raw of command.data[entity] ?? []) {
          const remote = documentSchemas[entity].parse(raw) as Document;
          if (remote.userId !== s.userId)
            throw Error("Cloud record ownership mismatch");
          if (
            s.operations.some(
              (o) => o.entity === entity && o.recordId === remote.id,
            ) ||
            s.conflicts.some(
              (c) => c.entity === entity && c.recordId === remote.id,
            )
          )
            continue;
          const arr = s.data[entity] as Document[];
          const index = arr.findIndex((d) => d.id === remote.id);
          if (index < 0) arr.push(remote);
          else if (arr[index].version <= remote.version) arr[index] = remote;
        }
      s.lastSyncedAt = now;
      break;
    }
    case "resolve": {
      const c = s.conflicts.find((c) => c.id === command.id);
      if (!c) throw Error("Conflict not found");
      if (
        command.expectedLocalVersion !== undefined &&
        command.expectedLocalVersion !== c.local.version
      )
        throw Error(
          "The local draft changed during review. Reopen the conflict to review the latest draft.",
        );
      s.operations = s.operations.filter(
        (o) => !(o.entity === c.entity && o.recordId === c.recordId),
      );
      const arr = s.data[c.entity] as Document[];
      const index = arr.findIndex((d) => d.id === c.recordId);
      arr[index] = c.remote;
      if (command.choice === "local") {
        const merged = documentSchemas[c.entity].parse(
          command.merged ?? c.local,
        ) as Document;
        save(s, c.entity, { ...merged, id: c.recordId, userId: s.userId }, now);
      }
      s.conflicts = s.conflicts.filter((x) => x.id !== c.id);
      break;
    }
    case "restore": {
      validateWorkspaceData(command.data, s.userId);
      // The outbox must create parents before children in PostgreSQL.
      for (const entity of [
        "categories",
        "recurring_series",
        "tasks",
        "workspaces",
        "task_cards",
        "task_events",
        "task_notes",
        "reminders",
        "user_settings",
      ] as const)
        for (const raw of command.data[entity] ?? []) {
          const d = documentSchemas[entity].parse(raw) as Document;
          if (d.userId !== s.userId)
            throw Error("This backup belongs to a different workspace");
          if (!(s.data[entity] as Document[]).some((x) => x.id === d.id))
            save(s, entity, d, now);
        }
      break;
    }
  }
  s.revision++;
  return s;
}
export function validateCommand(raw: unknown): Command {
  const c = z
    .object({ type: z.string() })
    .passthrough()
    .parse(raw) as unknown as Command;
  const allowed = [
    "syllabus",
    "restoreTask",
    "createTask",
    "editTask",
    "taskAction",
    "category",
    "note",
    "settings",
    "reminder",
    "maintain",
    "expireTasks",
    "syncAck",
    "syncError",
    "conflict",
    "pull",
    "resolve",
    "restore",
    "workspace",
    "taskCard",
    "checkItem",
    "archiveWorkspace",
    "historyVisibility",
  ];
  if (!allowed.includes(c.type)) throw Error("Unknown command");
  if (c.type === "syllabus") {
    z.string().max(10000).parse(c.text);
    z.number().int().positive().parse(c.expectedVersion);
  }
  if (c.type === "archiveWorkspace") z.uuid().nullable().parse(c.destinationId);
  if (c.type === "historyVisibility") {
    z.array(z.uuid()).max(100000).parse(c.ids);
    z.boolean().parse(c.hidden);
  }
  if ("id" in c) z.uuid().parse(c.id);
  if ("input" in c) taskInputSchema.parse(c.input);
  if (c.type === "editTask" && c.expectedVersion !== undefined)
    z.number().int().positive().parse(c.expectedVersion);
  if (c.type === "workspace") {
    if (c.name !== undefined) workspaceSchema.shape.name.parse(c.name);
    if (c.color !== undefined) workspaceSchema.shape.color.parse(c.color);
    if (c.customColor !== undefined) workspaceSchema.shape.customColor.parse(c.customColor);
    if (c.layout !== undefined) layoutSchema.partial().strict().parse(c.layout);
  }
  if (c.type === "taskCard" || c.type === "checkItem") z.uuid().parse(c.taskId);
  if (c.type === "taskCard") {
    if (c.workspaceId !== undefined) z.uuid().nullable().parse(c.workspaceId);
    if (c.layout !== undefined) layoutSchema.partial().strict().parse(c.layout);
    if (c.alwaysOnTop !== undefined) z.boolean().parse(c.alwaysOnTop);
  }
  if (c.type === "checkItem") {
    z.uuid().parse(c.itemId);
    z.boolean().parse(c.done);
  }
  if (c.type === "createTask" && c.workspaceId !== undefined)
    z.uuid().nullable().parse(c.workspaceId);
  if (c.type === "taskAction")
    z.enum([
      "complete",
      "reopen",
      "cancel",
      "archive",
      "unarchive",
      "delete",
      "skip",
    ]).parse(c.action);
  if (c.type === "editTask" && c.scope)
    z.enum(["one", "future", "series"]).parse(c.scope);
  if (c.type === "reminder")
    z.enum(["deliver", "dismiss", "snooze"]).parse(c.action);
  return c;
}
