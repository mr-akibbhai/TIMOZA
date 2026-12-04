// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { applyCommand, emptySnapshot } from "@timoza/core";
import { PaperTask } from "../../apps/web/src/PaperNote";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";

afterEach(cleanup);
const input = {
  title: "Study", description: "Original syllabus", deadline: "2027-12-01T12:00:00Z",
  timezone: "Asia/Dhaka", categoryId: null, priority: "medium" as const, labels: [],
  reminderMinutes: [],
};
const fixture = () => applyCommand(emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e"), {type:"createTask",input});

it("renders existing syllabus inline and opens the editor only from Edit", () => {
  const snapshot = fixture(), task = snapshot.data.tasks[0], edit = vi.fn();
  const context = {snapshot, edit, now: Date.parse("2026-12-01")} as unknown as AppContextValue;
  const ui = render(<AppContext.Provider value={context}><PaperTask task={task}/></AppContext.Provider>);
  expect(ui.getByText("Original syllabus")).toBeDefined();
  fireEvent.click(ui.getByRole("heading", {name:"Study"}));
  expect(edit).not.toHaveBeenCalled();
  fireEvent.click(ui.getByRole("button", {name:"Edit Study"}));
  expect(edit).toHaveBeenCalledExactlyOnceWith(task);
});

it("rejects a stale task editor save while retaining the previously saved syllabus", () => {
  const snapshot = fixture(), task = snapshot.data.tasks[0];
  const saved = applyCommand(snapshot, {type:"editTask", id:task.id, expectedVersion:task.version, input:{...input,description:"Latest syllabus"}});
  expect(() => applyCommand(saved, {type:"editTask",id:task.id,expectedVersion:task.version,input:{...input,description:"Stale draft"}})).toThrow("This task changed");
  expect(saved.data.tasks[0].description).toBe("Latest syllabus");
});
