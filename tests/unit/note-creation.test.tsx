// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";
import { CreateNoteButton } from "../../apps/web/src/CreateNoteButton";
import { NativeWindowControls } from "../../apps/web/src/NativeWindowControls";
import { TaskRow } from "../../apps/web/src/components";
import { applyCommand, emptySnapshot } from "@timoza/core";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("the retained task list restores archived Done tasks through the Active restoration command", async () => {
  let snapshot = applyCommand(emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e"), { type: "createTask", input: { title: "Archived Done", description: "Keep me", deadline: "2027-12-01T12:00:00Z", timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: [], reminderMinutes: [] } });
  const id = snapshot.data.tasks[0].id;
  snapshot = applyCommand(snapshot, { type: "taskAction", id, action: "complete" }); snapshot = applyCommand(snapshot, { type: "taskAction", id, action: "archive" });
  const execute = vi.fn(async () => {}), context = { snapshot, settings: snapshot.data.user_settings[0], now: Date.now(), execute } as unknown as AppContextValue;
  const ui = render(<AppContext.Provider value={context}><TaskRow task={snapshot.data.tasks[0]} /></AppContext.Provider>);
  fireEvent.click(ui.getByLabelText("Actions for Archived Done")); fireEvent.click(ui.getByRole("button", { name: "Restore task" }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith({ type: "restoreTask", id }));
});
function fixture(createNote = vi.fn(async () => "created-note-id")) {
  const selected = vi.fn();
  const ui = render(<AppContext.Provider value={{ createNote } as unknown as AppContextValue}><CreateNoteButton onCreated={selected} /></AppContext.Provider>);
  return { ui, createNote, selected };
}
it("creates and selects an unnamed note on one click without a dialog", async () => {
  const f = fixture();
  fireEvent.click(f.ui.getByRole("button", { name: "Create New Note" }));
  await waitFor(() => expect(f.selected).toHaveBeenCalledWith("created-note-id"));
  expect(f.createNote).toHaveBeenCalledExactlyOnceWith();
  expect(f.ui.queryByRole("dialog")).toBeNull();
});
it("holds a second click until the pending note creation finishes", async () => {
  let finish!: (id: string) => void;
  const createNote = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
  const f = fixture(createNote);
  fireEvent.click(f.ui.getByRole("button", { name: "Create New Note" }));
  const pending = f.ui.getByRole("button", { name: "Creating…" }) as HTMLButtonElement;
  expect(pending.disabled).toBe(true);
  fireEvent.click(pending);
  finish("created-note-id");
  await waitFor(() => expect(f.selected).toHaveBeenCalledOnce());
  expect(createNote).toHaveBeenCalledOnce();
});
it("shows a creation failure without selecting a phantom note", async () => {
  const f = fixture(vi.fn(async () => { throw Error("Could not save note"); }));
  fireEvent.click(f.ui.getByRole("button", { name: "Create New Note" }));
  await waitFor(() => expect(f.ui.getByRole("alert").textContent).toBe("Could not save note"));
  expect(f.selected).not.toHaveBeenCalled();
});
it("native controls request only minimize and hide, never deletion or quit", async () => {
  const windowControl = vi.fn(async () => {}); vi.stubGlobal("timoza", { windowControl });
  const ui = render(<NativeWindowControls />);
  fireEvent.click(ui.getByRole("button", { name: "Minimize TIMOZA window" }));
  fireEvent.click(ui.getByRole("button", { name: "Hide TIMOZA window" }));
  await waitFor(() => expect(windowControl).toHaveBeenCalledTimes(2)); expect(windowControl.mock.calls).toEqual([["minimize"], ["hide"]]);
});
