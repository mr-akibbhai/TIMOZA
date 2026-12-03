import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fitBounds, shouldRestoreTask, WindowStateStore } from "../../apps/desktop/src/window-state";

const primary = { x: 0, y: 0, width: 1920, height: 1040 };
const left = { x: -1280, y: 0, width: 1280, height: 984 };
const key = "71663ba0-b201-469f-8be1-8addb30bc32e:33a127e8-69c6-4f65-907f-1c0cdf13f862";

describe("native geometry across display changes", () => {
  it("preserves dimensions and negative coordinates on an available second monitor", () => {
    const b = { x: -1200, y: 120, width: 480, height: 520 };
    expect(fitBounds(b, [primary, left])).toEqual(b);
  });
  it("recovers a disconnected monitor and clamps every edge", () => {
    expect(fitBounds({ x: -1200, y: 1000, width: 480, height: 520 }, [primary]))
      .toEqual({ x: 0, y: 520, width: 480, height: 520 });
    expect(fitBounds({ x: 1900, y: -80, width: 480, height: 520 }, [primary]))
      .toEqual({ x: 1440, y: 0, width: 480, height: 520 });
  });
  it("shrinks oversized windows when the work area or resolution shrinks", () => {
    expect(fitBounds({ x: 30, y: 40, width: 2400, height: 1800 }, [left]))
      .toEqual(left);
  });
  it("keeps a window wholly on the display containing the largest portion", () => {
    expect(fitBounds({ x: -100, y: 20, width: 500, height: 300 }, [primary, left]))
      .toEqual({ x: 0, y: 20, width: 500, height: 300 });
  });
});

describe("device-local preferences", () => {
  it("preserves 1.2.1 workspace geometry without enabling content auto-resize", () => {
    const file = join(mkdtempSync(join(tmpdir(), "timoza-121-prefs-")), "windows.json");
    const legacy = { open: true, alwaysOnTop: false, minimized: false, mode: "normal", scrollTop: 90, bounds: left };
    writeFileSync(file, JSON.stringify({ version: 1, workspaces: { [key]: legacy }, notes: {} }));
    const original = readFileSync(file, "utf8"), state = new WindowStateStore(file);
    expect(state.workspaces[key]).toEqual({ ...legacy, autoSize: false });
    expect(readFileSync(file, "utf8")).toBe(original);
  });
  it("keeps multi-task note preferences separate from legacy single-task windows", () => {
    const file = join(mkdtempSync(join(tmpdir(), "timoza-note-prefs-")), "windows.json");
    const state = new WindowStateStore(file);
    state.workspaces[key] = { open: true, alwaysOnTop: false, autoSize: false, minimized: true, mode: "compact", scrollTop: 125, bounds: primary };
    state.notes[key] = { open: false, alwaysOnTop: true, bounds: left };
    state.save();
    const restored = new WindowStateStore(file);
    expect(restored.workspaces[key]).toEqual(state.workspaces[key]);
    expect(restored.notes[key]).toEqual(state.notes[key]);
  });
  it("round-trips open state, pin preference, widget and manual dimensions", () => {
    const file = join(mkdtempSync(join(tmpdir(), "timoza-window-state-")), "windows.json");
    const state = new WindowStateStore(file);
    state.notes[key] = { open: true, alwaysOnTop: false, bounds: { x: 10, y: 20, width: 480, height: 520 } };
    state.widget = { x: 90, y: 30, width: 440, height: 700 };
    state.save();
    const restored = new WindowStateStore(file);
    expect(restored.notes).toEqual(state.notes);
    expect(restored.widget).toEqual(state.widget);
  });
  it("reads legacy geometry without modifying the original file", () => {
    const folder = mkdtempSync(join(tmpdir(), "timoza-window-legacy-"));
    const legacy = join(folder, "note-windows.json"), text = JSON.stringify({ [key]: primary });
    writeFileSync(legacy, text);
    const state = new WindowStateStore(join(folder, "native-windows.json"), legacy);
    expect(state.legacyBounds[key]).toEqual(primary);
    expect(state.notes[key]).toBeUndefined(); // Legacy bounds alone do not auto-open anything.
    state.save();
    expect(readFileSync(legacy, "utf8")).toBe(text);
  });
  it("ignores corrupt entries while retaining valid account/task preferences", () => {
    const file = join(mkdtempSync(join(tmpdir(), "timoza-window-invalid-")), "windows.json");
    writeFileSync(file, JSON.stringify({ version: 1, notes: {
      [key]: { open: true, alwaysOnTop: true }, bad: { open: true },
    }, widget: { ...primary, width: -1 } }));
    const state = new WindowStateStore(file);
    expect(Object.keys(state.notes)).toEqual([key]);
    expect(state.widget).toBeUndefined();
    writeFileSync(file, "broken json");
    expect(new WindowStateStore(file).notes).toEqual({});
  });
  it("restores Active and Done tasks but never missing, deleted, archived or cancelled tasks", () => {
    const task = { status: "open", deletedAt: null, archived: false };
    expect(shouldRestoreTask(task)).toBe(true);
    expect(shouldRestoreTask({ ...task, status: "completed" })).toBe(true);
    for (const t of [undefined, { ...task, deletedAt: "2026-11-28T00:00:00Z" },
      { ...task, archived: true }, { ...task, status: "cancelled" }])
      expect(shouldRestoreTask(t)).toBe(false);
  });
});
