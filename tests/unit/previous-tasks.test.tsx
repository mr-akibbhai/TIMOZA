// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { applyCommand, emptySnapshot } from "@timoza/core";
import type { WorkspaceWindowPreferences } from "@timoza/types";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";
import { NoteOptions } from "../../apps/web/src/PaperNote";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const preferences: WorkspaceWindowPreferences = { alwaysOnTop: false, mode: "normal", scrollTop: 0 };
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
  const view = (id: string) => <AppContext.Provider value={context}><NoteOptions key={id} workspace={snapshot.data.workspaces.find(note => note.id === id)!} close={vi.fn()} native /></AppContext.Provider>;
  const ui = render(view(first.id));
  fireEvent.click(ui.getByText("Manage note"));
  await waitFor(() => expect(workspacePreferences).toHaveBeenCalledWith(snapshot.userId, first.id));
  const control = () => ui.getByLabelText("Note display mode", { exact: true }) as HTMLSelectElement;
  return { ui, view, control, pending, workspacePreferences, first, second, user: snapshot.userId };
}

it("updates the controlled control immediately while its mocked IPC acknowledgement is pending", async () => {
  const f = await fixture(); expect(f.control().value).toBe("normal");
  fireEvent.change(f.control(), { target: { value: "compact" } });
  expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.first.id, { mode: "compact" });
  expect(f.control().value).toBe("compact"); expect(f.control().disabled).toBe(true);
  await act(async () => f.pending.resolve({ ...preferences, mode: "compact" }));
  await waitFor(() => expect(f.control().disabled).toBe(false)); expect(f.control().value).toBe("compact");
});

it("rolls back the optimistic control and shows a failed native preference write", async () => {
  const f = await fixture(); fireEvent.change(f.control(), { target: { value: "compact" } }); expect(f.control().value).toBe("compact");
  await act(async () => f.pending.reject(new Error("Native preference write failed")));
  await waitFor(() => expect(f.ui.getByRole("alert").textContent).toContain("Native preference write failed"));
  expect(f.control().value).toBe("normal"); expect(f.control().disabled).toBe(false);
});

it("does not apply a delayed display-mode response to a different selected note", async () => {
  const f = await fixture(); fireEvent.change(f.control(), { target: { value: "compact" } }); f.ui.rerender(f.view(f.second.id));
  await waitFor(() => expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.second.id));
  await waitFor(() => expect(f.control().value).toBe("normal"));
  await act(async () => f.pending.resolve({ ...preferences, mode: "compact" }));
  expect(f.control().value).toBe("normal"); expect(f.control().disabled).toBe(false);
});

it("does not show an old note's display-mode failure in a different note", async () => {
  const f = await fixture(); fireEvent.change(f.control(), { target: { value: "compact" } }); f.ui.rerender(f.view(f.second.id));
  await waitFor(() => expect(f.workspacePreferences).toHaveBeenCalledWith(f.user, f.second.id));
  await waitFor(() => expect(f.control().value).toBe("normal"));
  await act(async () => f.pending.reject(new Error("Old note failed")));
  expect(f.ui.queryByRole("alert")).toBeNull(); expect(f.control().value).toBe("normal");
});
