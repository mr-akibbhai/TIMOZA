// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { applyCommand, emptySnapshot } from "@timoza/core";
import type { WorkspaceWindowPreferences } from "@timoza/types";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";
import { PreviousTasks } from "../../apps/web/src/PreviousTasks";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const preferences: WorkspaceWindowPreferences = { alwaysOnTop: true, mode: "normal", scrollTop: 0 };
function deferred() {
  let resolve!: (value: WorkspaceWindowPreferences) => void, reject!: (reason: Error) => void;
  const promise = new Promise<WorkspaceWindowPreferences>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function fixture() {
  let snapshot = applyCommand(emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e"), { type: "workspace", name: "First" });
  snapshot = applyCommand(snapshot, { type: "workspace", name: "Second" });
  const [first, second] = snapshot.data.workspaces, pending = deferred();
  const workspacePreferences = vi.fn((_user: string, _note: string, patch?: Partial<WorkspaceWindowPreferences>) => patch ? pending.promise : Promise.resolve({ ...preferences }));
  vi.stubGlobal("timoza", { workspacePreferences });
  const context = { snapshot, email: null, syncing: false, syncError: null } as unknown as AppContextValue;
  const view = (id: string) => <AppContext.Provider value={context}><PreviousTasks selectedNote={id} selectNote={vi.fn()} openTask={vi.fn()} advanced={vi.fn()} /></AppContext.Provider>;
  const ui = render(view(first.id));
  await waitFor(() => expect(ui.getByLabelText("Always on top", { exact: true })).toBeDefined());
  const checkbox = () => ui.getByLabelText("Always on top", { exact: true }) as HTMLInputElement;
  return { ui, view, checkbox, pending, workspacePreferences, first, second, user: snapshot.userId };
}

it("updates the controlled checkbox immediately while its real IPC acknowledgement is pending", async () => {
  const f = await fixture(); expect(f.checkbox().checked).toBe(true);
  fireEvent.click(f.checkbox());
  expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.first.id, { alwaysOnTop: false });
  expect(f.checkbox().checked).toBe(false); expect(f.checkbox().disabled).toBe(true);
  await act(async () => f.pending.resolve({ ...preferences, alwaysOnTop: false }));
  await waitFor(() => expect(f.checkbox().disabled).toBe(false)); expect(f.checkbox().checked).toBe(false);
});

it("rolls back the optimistic checkbox and shows a failed native preference write", async () => {
  const f = await fixture(); fireEvent.click(f.checkbox()); expect(f.checkbox().checked).toBe(false);
  await act(async () => f.pending.reject(new Error("Native preference write failed")));
  await waitFor(() => expect(f.ui.getByRole("alert").textContent).toContain("Native preference write failed"));
  expect(f.checkbox().checked).toBe(true); expect(f.checkbox().disabled).toBe(false);
});

it("does not apply a delayed pin response to a different selected note", async () => {
  const f = await fixture(); fireEvent.click(f.checkbox()); f.ui.rerender(f.view(f.second.id));
  await waitFor(() => expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.second.id));
  await waitFor(() => expect(f.checkbox().checked).toBe(true));
  await act(async () => f.pending.resolve({ ...preferences, alwaysOnTop: false }));
  expect(f.checkbox().checked).toBe(true); expect(f.checkbox().disabled).toBe(false);
});

it("does not show an old note's pin failure in a different note", async () => {
  const f = await fixture(); fireEvent.click(f.checkbox()); f.ui.rerender(f.view(f.second.id));
  await waitFor(() => expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.second.id));
  await waitFor(() => expect(f.checkbox().checked).toBe(true));
  await act(async () => f.pending.reject(new Error("Old note failed")));
  expect(f.ui.queryByRole("alert")).toBeNull(); expect(f.checkbox().checked).toBe(true);
});
