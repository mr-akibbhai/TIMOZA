import { z } from "zod";
const uuid = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const timezoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Invalid timezone");
export const priorities = ["critical", "high", "medium", "low"] as const;
export const entities = [
  "tasks",
  "categories",
  "task_events",
  "task_notes",
  "reminders",
  "recurring_series",
  "user_settings",
  "workspaces",
  "task_cards",
] as const;
export const baseSchema = z.object({
  id: uuid,
  userId: uuid,
  version: z.number().int().positive(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export const recurrenceSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "monthly", "custom"]),
    interval: z.number().int().min(1).max(365),
    start: timestamp,
    end: timestamp.nullable(),
    weekdays: z.array(z.number().int().min(1).max(7)),
    monthDay: z.number().int().min(1).max(31),
    exceptions: z.array(z.iso.date()),
    timezone: timezoneSchema,
  })
  .refine(
    (rule) => !rule.end || Date.parse(rule.end) >= Date.parse(rule.start),
    "Recurrence end must follow start",
  );
export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "Give your task a title").max(240),
  description: z.string().max(10000).default(""),
  shortDescription: z.string().max(1000).optional(),
  syllabusMode: z.enum(["text", "topics"]).optional(),
  categoryId: uuid.nullable(),
  priority: z.enum(priorities),
  deadline: timestamp,
  timezone: z.string().refine((v) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }, "Invalid timezone"),
  labels: z.array(z.string().trim().min(1).max(40)).max(20),
  reminderMinutes: z.array(z.number().int().min(0).max(525600)).max(20),
  checklist: z
    .array(
      z.object({
        id: uuid,
        text: z.string().trim().min(1).max(500),
        done: z.boolean(),
      }),
    )
    .max(100)
    .refine(
      (items) => new Set(items.map((i) => i.id)).size === items.length,
      "Duplicate checklist identity",
    )
    .optional(),
});
export const layoutSchema = z.object({
  x: z.number().int().min(0).max(20000),
  y: z.number().int().min(0).max(20000),
  width: z.number().int().min(240).max(2400),
  height: z.number().int().min(160).max(1800),
  mode: z.enum(["compact", "normal", "expanded"]),
  minimized: z.boolean(),
  closed: z.boolean(),
});
export const workspaceSchema = baseSchema.extend({
  name: z.string().trim().min(1).max(80),
  color: z.enum(["mint", "violet", "blue", "rose", "amber"]),
  customColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  layout: layoutSchema,
});
export const taskCardSchema = baseSchema
  .extend({
    taskId: uuid,
    workspaceId: uuid.nullable(),
    layout: layoutSchema,
    alwaysOnTop: z.boolean(),
  })
  .refine((card) => card.id === card.taskId, "A task has one independent card");
export const taskSchema = baseSchema
  .extend(taskInputSchema.shape)
  .extend({
    status: z.enum(["open", "completed", "cancelled"]),
    completedAt: timestamp.nullable(),
    archived: z.boolean(),
    deletedAt: timestamp.nullable(),
    seriesId: uuid.nullable(),
    occurrenceKey: z.iso.date().nullable(),
    overdueRecordedFor: timestamp.nullable(),
    scheduleSuppressed: z.boolean().optional(),
  })
  .refine(
    (task) => (task.status === "completed") === (task.completedAt !== null),
    "Completed tasks require a completion timestamp",
  )
  .refine(
    (task) => (task.seriesId === null) === (task.occurrenceKey === null),
    "Recurring tasks require an occurrence identity",
  );
export const categorySchema = baseSchema.extend({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export const eventSchema = baseSchema.extend({
  version: z.literal(1),
  taskId: uuid,
  kind: z.enum([
    "created",
    "updated",
    "completed",
    "reopened",
    "cancelled",
    "overdue",
    "rescheduled",
    "priority_changed",
    "category_changed",
    "archived",
    "unarchived",
    "deleted",
    "note_added",
    "skipped",
  ]),
  title: z.string().max(240),
  detail: z.string().max(10000),
  context: z.object({
    description: z.string().max(10000),
    deadline: timestamp,
    timezone: timezoneSchema,
    status: z.enum(["open", "completed", "cancelled"]),
    completedAt: timestamp.nullable(),
    workspaceId: uuid.nullable(),
    workspaceName: z.string().max(80).nullable(),
  }).optional(),
});
export const noteSchema = baseSchema.extend({
  taskId: uuid.nullable(),
  text: z.string().max(20000),
});
export const reminderSchema = baseSchema.extend({
  taskId: uuid,
  scheduledAt: timestamp,
  deliveredAt: timestamp.nullable(),
  dismissedAt: timestamp.nullable(),
  snoozedUntil: timestamp.nullable(),
  kind: z.enum(["before", "overdue"]),
  suppressedByTask: z.boolean().optional(),
});
export const seriesSchema = baseSchema.extend({
  template: taskInputSchema,
  rule: recurrenceSchema,
  active: z.boolean(),
  generatedThrough: z.iso.date().nullable(),
});
export const settingsSchema = baseSchema.extend({
  theme: z.enum(["light", "dark", "system"]),
  accent: z.enum(["mint", "violet", "blue"]),
  timezone: timezoneSchema,
  hour24: z.boolean(),
  dateFormat: z.enum(["medium", "short"]),
  weekStart: z.number().int().min(0).max(1),
  notifications: z.boolean(),
  sound: z.boolean(),
  snoozeMinutes: z.number().int().min(1).max(1440),
  widget: z.object({
    expanded: z.boolean(),
    alwaysOnTop: z.boolean(),
    opacity: z.number().min(0.35).max(1),
    startup: z.boolean(),
    x: z.number().optional(),
    y: z.number().optional(),
  }),
});
export type Base = z.infer<typeof baseSchema>;
export type Task = z.infer<typeof taskSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type Category = z.infer<typeof categorySchema>;
export type TaskEvent = z.infer<typeof eventSchema>;
export type TaskNote = z.infer<typeof noteSchema>;
export type Reminder = z.infer<typeof reminderSchema>;
export type RecurringSeries = z.infer<typeof seriesSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Recurrence = z.infer<typeof recurrenceSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type TaskCard = z.infer<typeof taskCardSchema>;
export type NoteLayout = z.infer<typeof layoutSchema>;
export type Entity = (typeof entities)[number];
export type Documents = {
  tasks: Task;
  categories: Category;
  task_events: TaskEvent;
  task_notes: TaskNote;
  reminders: Reminder;
  recurring_series: RecurringSeries;
  user_settings: Settings;
  workspaces: Workspace;
  task_cards: TaskCard;
};
export type Document = Documents[Entity];
export type Data = { [K in Entity]: Documents[K][] };
export const documentSchemas = {
  tasks: taskSchema,
  categories: categorySchema,
  task_events: eventSchema,
  task_notes: noteSchema,
  reminders: reminderSchema,
  recurring_series: seriesSchema,
  user_settings: settingsSchema,
  workspaces: workspaceSchema,
  task_cards: taskCardSchema,
};
export interface Operation {
  id: string;
  entity: Entity;
  recordId: string;
  record: Document;
  baseVersion: number;
  createdAt: string;
  attempts: number;
  error?: string;
}
export interface Conflict {
  id: string;
  entity: Entity;
  recordId: string;
  local: Document;
  remote: Document;
  detectedAt: string;
}
export interface Snapshot {
  schemaVersion: 1;
  hiddenHistoryIds?: string[];
  userId: string;
  revision: number;
  data: Data;
  operations: Operation[];
  conflicts: Conflict[];
  lastSyncedAt: string | null;
}
export type Command =
  | { type: "expireTasks"; now?: string }
  | { type: "syllabus"; id: string; text: string; expectedVersion: number }
  | { type: "restoreTask"; id: string }
  | {
      type: "createTask";
      input: TaskInput;
      recurrence?: Recurrence;
      workspaceId?: string | null;
    }
  | {
      type: "workspace";
      id?: string;
      name?: string;
      color?: Workspace["color"];
      customColor?: Workspace["customColor"];
      layout?: Partial<NoteLayout>;
    }
  | {
      type: "taskCard";
      taskId: string;
      workspaceId?: string | null;
      layout?: Partial<NoteLayout>;
      alwaysOnTop?: boolean;
    }
  | { type: "checkItem"; taskId: string; itemId: string; done: boolean }
  | { type: "archiveWorkspace"; id: string; destinationId: string | null }
  | { type: "historyVisibility"; ids: string[]; hidden: boolean }
  | {
      type: "editTask";
      id: string;
      expectedVersion?: number;
      input: TaskInput;
      scope?: "one" | "future" | "series";
      rule?: Recurrence;
    }
  | {
      type: "taskAction";
      id: string;
      action:
        | "complete"
        | "reopen"
        | "cancel"
        | "archive"
        | "unarchive"
        | "delete"
        | "skip";
    }
  | { type: "category"; name: string; color: string }
  | { type: "note"; taskId: string | null; text: string; id?: string }
  | { type: "settings"; patch: Partial<Omit<Settings, keyof Base>> }
  | {
      type: "reminder";
      id: string;
      action: "deliver" | "dismiss" | "snooze";
      minutes?: number;
    }
  | { type: "maintain"; now?: string }
  | { type: "syncAck"; operationId: string; remote: Document }
  | { type: "syncError"; operationId: string; error: string }
  | { type: "conflict"; operationId: string; remote: Document }
  | { type: "pull"; data: Partial<Data> }
  | {
      type: "resolve";
      id: string;
      choice: "local" | "remote";
      merged?: Document;
      expectedLocalVersion?: number;
    }
  | { type: "restore"; data: Data };
export interface Repository {
  read(): Promise<Snapshot>;
  execute(command: Command): Promise<Snapshot>;
  subscribe?(fn: () => void): () => void;
  close?(): void;
}
export interface DesktopBridge {
  windowControl(action: "minimize" | "hide"): Promise<void>;
  history(userId: string, workspaceId?: string): Promise<void>;
  onHistoryOpened(fn: (workspaceId: string | null) => void): () => void;
  showTask(userId: string, taskId: string): Promise<string>;
  fitWorkspace(userId: string, workspaceId: string, height: number): Promise<void>;
  update(action: 'status' | 'check' | 'download' | 'install'): Promise<DesktopUpdateState>;
  readonly role: "dashboard" | "widget" | "note" | "workspace";
  initializeAccount(userId: string | null): Promise<void>;
  currentAccount(): Promise<string | null>;
  onAccountChanged(fn: (userId: string | null) => void): () => void;
  onClockChanged(fn: () => void): () => void;
  read(userId: string): Promise<Snapshot>;
  execute(userId: string, command: Command): Promise<Snapshot>;
  widget(
    action: "show" | "hide" | "dashboard" | "toggle" | "quit",
  ): Promise<void>;
  startupPreference(enabled?: boolean): Promise<boolean | null>;
  note(
    action: "open" | "close" | "topmost",
    userId: string,
    taskId: string,
    alwaysOnTop?: boolean,
  ): Promise<void>;
  onChange(fn: () => void): () => void;
  noteState(userId: string, taskId: string): Promise<{ alwaysOnTop: boolean }>;
  workspaceWindow(action: "open" | "close" | "minimize", userId: string, workspaceId: string): Promise<void>;
  workspacePreferences(userId: string, workspaceId: string, patch?: Partial<WorkspaceWindowPreferences>): Promise<WorkspaceWindowPreferences>;
}
export interface DesktopUpdateState {
  status: 'idle' | 'current' | 'available' | 'downloaded' | 'blocked';
  currentVersion: string; version?: string; notes?: string; message: string;
}
export interface WorkspaceWindowPreferences {
  alwaysOnTop: boolean;
  mode: "compact" | "normal" | "expanded";
  scrollTop: number;
}
declare global {
  interface Window {
    timoza?: DesktopBridge;
  }
}
