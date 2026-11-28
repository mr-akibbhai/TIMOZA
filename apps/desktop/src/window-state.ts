import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export const boundsSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive().max(16384),
  height: z.number().int().positive().max(16384),
});
export type Bounds = z.infer<typeof boundsSchema>;
const noteStateSchema = z.object({
  open: z.boolean(),
  alwaysOnTop: z.boolean(),
  bounds: boundsSchema.optional(),
});
export type NoteWindowState = z.infer<typeof noteStateSchema>;
export const workspacePreferenceSchema = z.object({
  alwaysOnTop: z.boolean(),
  mode: z.enum(["compact", "normal", "expanded"]),
  scrollTop: z.number().min(0).max(10000000),
});
const workspaceStateSchema = noteStateSchema.extend({
  minimized: z.boolean().default(false),
  mode: workspacePreferenceSchema.shape.mode.default("normal"),
  scrollTop: workspacePreferenceSchema.shape.scrollTop.default(0),
});
export type WorkspaceWindowState = z.infer<typeof workspaceStateSchema>;
const keySchema = z.string().regex(/^[a-f0-9-]{36}:[a-f0-9-]{36}$/i);

// Work areas and window bounds are both in Electron's device-independent pixels.
export function fitBounds(bounds: Bounds, areas: Bounds[]): Bounds {
  if (!areas.length) throw Error("No display work area available");
  const intersection = (area: Bounds) =>
    Math.max(0, Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x)) *
    Math.max(0, Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y));
  const area = areas.reduce((best, next) =>
    intersection(next) > intersection(best) ? next : best,
  );
  const width = Math.min(bounds.width, area.width),
    height = Math.min(bounds.height, area.height);
  return {
    x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)),
    width,
    height,
  };
}

export function shouldRestoreTask(task?: {
  status: string;
  deletedAt: string | null;
  archived: boolean;
}) {
  return !!task && task.status === "open" && !task.deletedAt && !task.archived;
}

export class WindowStateStore {
  readonly notes: Record<string, NoteWindowState> = {};
  readonly workspaces: Record<string, WorkspaceWindowState> = {};
  readonly legacyBounds: Record<string, Bounds> = {};
  widget?: Bounds;
  constructor(readonly file: string, legacyFile?: string) {
    try {
      const raw = JSON.parse(readFileSync(file, "utf8"));
      if (raw.version === 1 && raw.notes && typeof raw.notes === "object") {
        for (const [key, value] of Object.entries(raw.notes)) {
          const parsed = noteStateSchema.safeParse(value);
          if (keySchema.safeParse(key).success && parsed.success)
            this.notes[key] = parsed.data;
        }
        this.widget = boundsSchema.safeParse(raw.widget).data;
        for (const [key, value] of Object.entries(raw.workspaces ?? {})) {
          const parsed = workspaceStateSchema.safeParse(value);
          if (keySchema.safeParse(key).success && parsed.success) this.workspaces[key] = parsed.data;
        }
      }
    } catch {
      // Window preferences never prevent opening the existing task database.
    }
    if (legacyFile && existsSync(legacyFile)) {
      try {
        for (const [key, value] of Object.entries(JSON.parse(readFileSync(legacyFile, "utf8")))) {
          const parsed = boundsSchema.safeParse(value);
          if (keySchema.safeParse(key).success && parsed.success)
            this.legacyBounds[key] = parsed.data;
        }
      } catch { /* Leave the legacy file untouched. */ }
    }
  }
  save() {
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify({ version: 1, notes: this.notes, workspaces: this.workspaces, widget: this.widget }),
      { mode: 0o600, flag: "wx" });
    renameSync(temporary, this.file);
  }
}
