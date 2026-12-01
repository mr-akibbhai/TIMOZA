// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { applyCommand, emptySnapshot } from "@timoza/core";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";
import { PaperTask } from "../../apps/web/src/PaperNote";
afterEach(cleanup);
it("collapses after the same in-flight blur save without losing the draft or issuing a duplicate command", async () => {
  const snapshot = applyCommand(emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e"), { type: "createTask", input: {
    title: "Task", description: "Saved", deadline: "2027-12-01T12:00:00Z", timezone: "Asia/Dhaka", categoryId: null, priority: "medium", labels: [], reminderMinutes: [],
  } });
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; }), execute = vi.fn(() => pending);
  const ui = render(<AppContext.Provider value={{ snapshot, now: Date.parse("2026-12-01T00:00:00Z"), execute } as unknown as AppContextValue}><PaperTask task={snapshot.data.tasks[0]} /></AppContext.Provider>);
  const toggle = ui.getByRole("button", { name: /^Syllabus/ }); fireEvent.click(toggle);
  const field = ui.getByLabelText("Syllabus for Task"); fireEvent.change(field, { target: { value: "Draft\nSecond line" } });
  fireEvent.blur(field); fireEvent.click(toggle);
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  await act(async () => { finish(); await pending; });
  await waitFor(() => expect(toggle.getAttribute("aria-expanded")).toBe("false"));
  expect(execute).toHaveBeenCalledWith({ type: "syllabus", id: snapshot.data.tasks[0].id, text: "Draft\nSecond line", expectedVersion: 1 });
});
