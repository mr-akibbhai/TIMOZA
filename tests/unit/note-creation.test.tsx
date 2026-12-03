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
function fixture() {
  const createNote = vi.fn(async () => "created-note-id"), selected = vi.fn();
  const ui = render(<AppContext.Provider value={{ createNote } as unknown as AppContextValue}><CreateNoteButton onCreated={selected} /></AppContext.Provider>);
  fireEvent.click(ui.getByRole("button", { name: "Create New Note" }));
  return { ui, createNote, selected };
}
it("creates an unnamed note without requiring a name or a category", async () => {
  const f = fixture(); expect(f.ui.getByText("This will create a separate note for your tasks.")).toBeDefined();
  fireEvent.click(f.ui.getByRole("button", { name: "Create Note" }));
  await waitFor(() => expect(f.selected).toHaveBeenCalledWith("created-note-id"));
  expect(f.createNote).toHaveBeenCalledExactlyOnceWith("Untitled Note");
});
it("uses an optional trimmed name and selects the new note", async () => {
  const f = fixture(); fireEvent.change(f.ui.getByLabelText("Note Name (Optional)"), { target: { value: "  Varsity  " } });
  fireEvent.click(f.ui.getByRole("button", { name: "Create Note" }));
  await waitFor(() => expect(f.selected).toHaveBeenCalledOnce()); expect(f.createNote).toHaveBeenCalledExactlyOnceWith("Varsity");
});
it("cancelling new note creation makes no durable write", () => {
  const f = fixture(); fireEvent.click(f.ui.getByRole("button", { name: "Cancel" })); expect(f.createNote).not.toHaveBeenCalled(); expect(f.selected).not.toHaveBeenCalled();
});
it("keeps a failed creation open with an error instead of selecting a phantom note", async () => {
  const f = fixture(); f.createNote.mockRejectedValueOnce(new Error("Could not save note"));
  fireEvent.click(f.ui.getByRole("button", { name: "Create Note" }));
  await waitFor(() => expect(f.ui.getByRole("alert").textContent).toBe("Could not save note")); expect(f.selected).not.toHaveBeenCalled();
});
it("native controls request only minimize and hide, never deletion or quit", async () => {
  const windowControl = vi.fn(async () => {}); vi.stubGlobal("timoza", { windowControl });
  const ui = render(<NativeWindowControls />);
  fireEvent.click(ui.getByRole("button", { name: "Minimize TIMOZA window" }));
  fireEvent.click(ui.getByRole("button", { name: "Hide TIMOZA window" }));
  await waitFor(() => expect(windowControl).toHaveBeenCalledTimes(2)); expect(windowControl.mock.calls).toEqual([["minimize"], ["hide"]]);
});
