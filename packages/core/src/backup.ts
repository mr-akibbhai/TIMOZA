import { z } from "zod";
import {
  documentSchemas,
  entities,
  type Snapshot,
  type Data,
} from "@timoza/types";
const dataSchema = z.object({
  tasks: z.array(documentSchemas.tasks),
  categories: z.array(documentSchemas.categories),
  task_events: z.array(documentSchemas.task_events),
  task_notes: z.array(documentSchemas.task_notes),
  reminders: z.array(documentSchemas.reminders),
  recurring_series: z.array(documentSchemas.recurring_series),
  user_settings: z.array(documentSchemas.user_settings),
  workspaces: z.array(documentSchemas.workspaces).default([]),
  task_cards: z.array(documentSchemas.task_cards).default([]),
});
const backupSchema = z.object({
  schemaVersion: z.literal(1),
  product: z.literal("TIMOZA"),
  userId: z.uuid(),
  exportedAt: z.iso.datetime(),
  timezone: z.string(),
  data: dataSchema,
  checksum: z.string().length(64),
});
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
async function digest(data: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(canonical(data))),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function exportBackup(snapshot: Snapshot) {
  const body = {
    schemaVersion: 1 as const,
    product: "TIMOZA" as const,
    userId: snapshot.userId,
    exportedAt: new Date().toISOString(),
    timezone: snapshot.data.user_settings[0].timezone,
    data: snapshot.data,
  };
  return JSON.stringify({ ...body, checksum: await digest(body) }, null, 2);
}
export async function validateBackup(
  text: string,
  userId: string,
): Promise<{ data: Data; counts: Record<string, number> }> {
  if (text.length > 25 * 1024 * 1024) throw Error("Backup exceeds 25 MB");
  const raw = JSON.parse(text);
  const parsed = backupSchema.parse(raw);
  const { checksum, ...body } = raw;
  if ((await digest(body)) !== checksum)
    throw Error("Backup integrity check failed");
  if (parsed.userId !== userId)
    throw Error(
      "This backup belongs to a different workspace. Sign in to its original account.",
    );
  validateWorkspaceData(parsed.data, userId);
  return {
    data: parsed.data,
    counts: Object.fromEntries(entities.map((e) => [e, parsed.data[e].length])),
  };
}
export function validateWorkspaceData(data: Data, userId: string) {
  data = dataSchema.parse(data);
  for (const entity of entities) {
    const ids = new Set<string>();
    for (const d of data[entity]) {
      if (d.userId !== userId || ids.has(d.id))
        throw Error("Backup contains invalid ownership or duplicate records");
      ids.add(d.id);
    }
  }
  if (data.user_settings.length !== 1 || data.user_settings[0].id !== userId)
    throw Error("Backup must contain exactly one workspace settings record");
  const tasks = new Set(data.tasks.map((t) => t.id)),
    cats = new Set(data.categories.map((c) => c.id)),
    series = new Set(data.recurring_series.map((r) => r.id));
  const occurrenceKeys = new Set<string>();
  const workspaces = new Set(data.workspaces.map((w) => w.id));
  for (const c of data.task_cards)
    if (
      !tasks.has(c.taskId) ||
      (c.workspaceId && !workspaces.has(c.workspaceId))
    )
      throw Error("Backup contains a broken sticky-note reference");
  for (const t of data.tasks) {
    if (
      (t.categoryId && !cats.has(t.categoryId)) ||
      (t.seriesId && !series.has(t.seriesId))
    )
      throw Error("Backup contains a broken task reference");
    if (t.seriesId) {
      const key = `${t.seriesId}:${t.occurrenceKey}`;
      if (occurrenceKeys.has(key))
        throw Error("Backup contains duplicate occurrences");
      occurrenceKeys.add(key);
    }
  }
  for (const r of data.recurring_series)
    if (r.template.categoryId && !cats.has(r.template.categoryId))
      throw Error("Backup contains a broken category reference");
  for (const r of [...data.reminders, ...data.task_events, ...data.task_notes])
    if (r.taskId && !tasks.has(r.taskId))
      throw Error("Backup contains a broken task reference");
}
