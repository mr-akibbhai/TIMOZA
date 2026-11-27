// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { applyCommand, emptySnapshot } from "@timoza/core";
import { Button, Countdown, Modal } from "@timoza/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MiniWidget } from "../../apps/web/src/Widget";
import { CountdownPage } from "../../apps/web/src/Tasks";
import { AppContext, type AppContextValue } from "../../apps/web/src/context";
afterEach(cleanup);
describe("accessible shared controls", () => {
  it("orders deadlines by the absolute instant when UTC offsets differ", () => {
    let snapshot = emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e");
    for (const [title, deadline] of [
      ["Later in UTC", "2027-01-01T00:30:00-05:00"],
      ["Earlier in UTC", "2027-01-01T01:00:00Z"],
    ])
      snapshot = applyCommand(snapshot, {
        type: "createTask",
        input: {
          title,
          deadline,
          timezone: "UTC",
          description: "",
          categoryId: null,
          priority: "medium",
          labels: [],
          reminderMinutes: [],
        },
      });
    const context = {
      snapshot,
      settings: snapshot.data.user_settings[0],
      now: Date.now(),
      edit: vi.fn(),
    } as unknown as AppContextValue;
    render(
      <AppContext.Provider value={context}>
        <CountdownPage />
      </AppContext.Provider>,
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["Earlier in UTC", "Later in UTC"]);
  });
  it("shows every open task in expanded Mini, including tasks beyond the twentieth", () => {
    let snapshot = emptySnapshot("71663ba0-b201-469f-8be1-8addb30bc32e");
    for (let i = 1; i <= 26; i++)
      snapshot = applyCommand(snapshot, {
        type: "createTask",
        input: {
          title: `Upcoming task ${i}`,
          description: "",
          categoryId: null,
          priority: "medium",
          deadline: "2027-01-01T00:00:00Z",
          timezone: "Asia/Dhaka",
          labels: [],
          reminderMinutes: [],
        },
      });
    snapshot.data.user_settings[0].widget.expanded = true;
    const context = {
      snapshot,
      settings: snapshot.data.user_settings[0],
      now: Date.now(),
      edit: vi.fn(),
      execute: vi.fn().mockResolvedValue(undefined),
    } as unknown as AppContextValue;
    render(
      <AppContext.Provider value={context}>
        <MiniWidget preview />
      </AppContext.Provider>,
    );
    for (let i = 1; i <= 26; i++)
      expect(
        screen.getByRole("button", { name: `Upcoming task ${i}` }),
      ).toBeTruthy();
  });
  it("announces absolute countdown units and an explicit expired state", () => {
    const now = Date.parse("2026-11-25T00:00:00Z");
    const { rerender } = render(
      <Countdown deadline="2026-11-26T01:02:03Z" now={now} />,
    );
    expect(
      screen.getByLabelText("1 days 1 hours 2 minutes 3 seconds remaining"),
    ).toBeTruthy();
    rerender(
      <Countdown deadline="2026-11-26T01:02:03Z" now={now + 100000000} />,
    );
    expect(screen.getByLabelText("Overdue")).toBeTruthy();
    expect(screen.getByText("Deadline passed")).toBeTruthy();
  });
  it("provides a labelled modal and keyboard dismissal", async () => {
    const close = vi.fn();
    render(
      <Modal open onOpenChange={close} title="Review your changes">
        <Button>Keep my draft</Button>
      </Modal>,
    );
    expect(
      screen.getByRole("dialog", { name: "Review your changes" }),
    ).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), {
      key: "Escape",
      code: "Escape",
    });
    await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  });
});
