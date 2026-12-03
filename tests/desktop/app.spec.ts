import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
} from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openAdvancedTools, waitForInitialDocument } from "./readiness";
let app: ElectronApplication;
let userData: string;
test.describe.configure({ mode: "serial" });
const launch = async () => {
  app = await electron.launch({
    ...(process.env.TIMOZA_PACKAGED === "1"
      ? { executablePath: resolve(process.env.TIMOZA_TEST_EXECUTABLE ?? "release/win-unpacked/TIMOZA.exe"), args: [] }
      : { args: [resolve("apps/desktop")] }),
    env: { ...process.env, TIMOZA_TEST: "1", TIMOZA_TEST_DATA: userData },
  });
  await waitForInitialDocument(app);
  const controller = app.windows().find((p) => p.url().startsWith("file:") && !p.url().includes("#"))!;
  await openAdvancedTools(controller);
  await controller.evaluate(() => window.timoza!.widget("show"));
  return app;
};
test.beforeAll(async () => {
  userData = await mkdtemp(join(tmpdir(), "timoza-electron-test-"));
  app = await launch();
  await expect
    .poll(() => app.windows().filter((w) => w.url().startsWith("file:")).length)
    .toBe(2);
});
test.afterAll(async () => {
  await app?.close(); /* Isolated test data is retained for diagnosis; never delete user data. */
});
test("creates isolated dashboard and independent normal-layer widget", async () => {
  await expect.poll(() => app.windows().length).toBe(2);
  const windows = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({
      title: w.getTitle(),
      onTop: w.isAlwaysOnTop(),
    })),
  );
  expect(windows.some((w) => w.onTop)).toBe(false);
  for (const w of app.windows()) {
    await expect
      .poll(() =>
        w.evaluate(() => ({
          node: typeof (window as unknown as { require: unknown }).require,
          process: typeof (window as unknown as { process: unknown }).process,
          bridge: typeof window.timoza,
        })),
      )
      .toEqual({ node: "undefined", process: "undefined", bridge: "object" });
  }
});
test("SQLite changes propagate between dashboard and widget", async () => {
  const dashboard = app.windows().find((w) => !w.url().includes("#widget"))!;
  const widget = app.windows().find((w) => w.url().includes("#widget"))!;
  await expect(dashboard.getByRole("button", { name: "New task", exact: true })).toBeVisible();
  const uid = await dashboard.evaluate(() => window.timoza!.currentAccount());
  expect(await widget.evaluate(() => window.timoza!.currentAccount())).toBe(uid);
  await dashboard
    .getByRole("button", { name: "New task", exact: true })
    .click();
  await dashboard.getByLabel("Task title").fill("Persisted desktop task");
  await dashboard
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(widget.getByText("Persisted desktop task")).toBeVisible();
  expect(await dashboard.evaluate(() => localStorage.getItem("timoza-local-id"))).toBe(uid);
  await widget
    .getByRole("button", { name: "Complete Persisted desktop task" })
    .click();
  await expect(widget.getByText("Persisted desktop task")).toBeHidden();
});
test("widget can be hidden and shown through restricted IPC", async () => {
  const dashboard = app.windows().find((w) => !w.url().includes("#widget"))!;
  await dashboard.evaluate(() => window.timoza!.widget("hide"));
  expect(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes("#widget"))!
        .isVisible(),
    ),
  ).toBe(false);
  await dashboard.evaluate(() => window.timoza!.widget("show"));
  expect(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes("#widget"))!
        .isVisible(),
    ),
  ).toBe(true);
});
test("changes topmost/opacity and keeps the widget useful with a hidden dashboard", async () => {
  const dashboard = app.windows().find((w) => !w.url().includes("#widget"))!,
    widget = app.windows().find((w) => w.url().includes("#widget"))!;
  await widget.evaluate(() =>
    window.timoza!.preferences({
      expanded: true,
      alwaysOnTop: false,
      opacity: 0.8,
      startup: false,
    }),
  );
  const state = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().includes("#widget"),
    )!;
    return { top: w.isAlwaysOnTop(), opacity: w.getOpacity() };
  });
  expect(state.top).toBe(false);
  expect(state.opacity).toBeCloseTo(0.8, 1);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => !w.webContents.getURL().includes("#widget"))!
      .close(),
  );
  await expect(
    widget.getByRole("button", { name: "Quick add", exact: true }),
  ).toBeVisible();
  await widget.evaluate(() => window.timoza!.widget("dashboard"));
  await expect(
    dashboard.getByRole("button", { name: "New task", exact: true }),
  ).toBeVisible();
  await widget.evaluate(() =>
    window.timoza!.preferences({
      expanded: false,
      alwaysOnTop: true,
      opacity: 1,
      startup: false,
    }),
  );
});
test("rejects invalid IPC commands", async () => {
  const dashboard = app.windows().find((w) => !w.url().includes("#widget"))!;
  const result = await dashboard.evaluate(async () => {
    try {
      await window.timoza!.execute(localStorage.getItem("timoza-local-id")!, {
        type: "runCommand",
      } as never);
      return "accepted";
    } catch {
      return "rejected";
    }
  });
  expect(result).toBe("rejected");
});
test("SQLite and completed history survive restart", async () => {
  await app.close();
  app = await launch();
  await expect
    .poll(() =>
      app
        .windows()
        .some(
          (window) =>
            window.url().startsWith("file:") &&
            !window.url().includes("#widget"),
        ),
    )
    .toBe(true);
  const dashboard = app
    .windows()
    .find(
      (window) =>
        window.url().startsWith("file:") && !window.url().includes("#widget"),
    )!;
  await dashboard
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "History", exact: true })
    .click();
  await expect(
    dashboard.getByText("Persisted desktop task").first(),
  ).toBeVisible();
  await expect(
    dashboard.getByText("Task completed", { exact: true }),
  ).toBeVisible();
});

test("independent floating notes keep secure IPC, topmost and per-window bounds", async () => {
  const dashboard = app
    .windows()
    .find((w) => !w.url().includes("#widget") && !w.url().includes("#note="))!;
  const ids = await dashboard.evaluate(async () => {
    const uid = localStorage.getItem("timoza-local-id")!;
    await window.timoza!.execute(uid, {
      type: "workspace",
      name: "Floating university",
    });
    const workspaceId = (await window.timoza!.read(uid)).data.workspaces.at(
      -1,
    )!.id;
    const taskIds: string[] = [];
    for (const title of ["Floating networks", "Floating research"]) {
      const next = await window.timoza!.execute(uid, {
        type: "createTask",
        workspaceId,
        input: {
          title,
          description: "Long reading material\n".repeat(80),
          categoryId: null,
          deadline: "2027-12-01T00:00:00Z",
          timezone: "Asia/Dhaka",
          priority: "medium",
          labels: [],
          reminderMinutes: [],
        },
      });
      const id = next.data.tasks.at(-1)!.id;
      taskIds.push(id);
      await window.timoza!.note("open", uid, id);
    }
    return { uid, taskIds };
  });
  await expect
    .poll(() => app.windows().filter((w) => w.url().includes("#note=")).length)
    .toBe(2);
  const first = app.windows().find((w) => w.url().includes(ids.taskIds[0]))!;
  await expect(
    first.getByRole("button", { name: "Task actions: Floating networks", exact: true }),
  ).toBeVisible();
  expect(
    await first.evaluate(() => ({
      node: typeof (window as unknown as { require: unknown }).require,
      process: typeof (window as unknown as { process: unknown }).process,
    })),
  ).toEqual({ node: "undefined", process: "undefined" });
  const rejected = await first.evaluate(
    async ({ uid, other }) => {
      const statuses = [];
      try {
        await window.timoza!.note("close", uid, other);
        statuses.push(false);
      } catch {
        statuses.push(true);
      }
      try {
        await window.timoza!.read("9bab1919-28c0-4c81-8fe9-d148922b9abb");
        statuses.push(false);
      } catch {
        statuses.push(true);
      }
      try {
        await window.timoza!.note(
          "topmost",
          uid,
          location.hash.slice(6),
          "true" as never,
        );
        statuses.push(false);
      } catch {
        statuses.push(true);
      }
      return statuses;
    },
    { uid: ids.uid, other: ids.taskIds[1] },
  );
  expect(rejected).toEqual([true, true, true]);
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("topmost", uid, id, true), { uid: ids.uid, id: ids.taskIds[0] });
  await expect
    .poll(() =>
      app.evaluate(
        ({ BrowserWindow }, id) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.webContents.getURL().includes(id))!
            .isAlwaysOnTop(),
        ids.taskIds[0],
      ),
    )
    .toBe(false);
  const expectedBounds = await app.evaluate(({ BrowserWindow }, id) => {
    const window = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().includes(id),
    )!;
    window.setBounds({ x: 120, y: 140, width: 480, height: 520 });
    return window.getBounds();
  }, ids.taskIds[0]);
  await dashboard.evaluate(({ uid, id }) => window.timoza!.note("close", uid, id), { uid: ids.uid, id: ids.taskIds[0] });
  await expect
    .poll(() => app.windows().filter((w) => w.url().includes("#note=")).length)
    .toBe(1);
  await dashboard.evaluate(
    async ({ uid, id }) => window.timoza!.note("open", uid, id),
    { uid: ids.uid, id: ids.taskIds[0] },
  );
  await expect
    .poll(() => app.windows().filter((w) => w.url().includes("#note=")).length)
    .toBe(2);
  await expect
    .poll(() =>
      app.evaluate(
        ({ BrowserWindow }, id) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.webContents.getURL().includes(id))!
            .getBounds(),
        ids.taskIds[0],
      ),
    )
    .toEqual(expectedBounds);
  for (const id of ids.taskIds)
    await dashboard.evaluate(
      async ({ uid, id }) => window.timoza!.note("close", uid, id),
      { uid: ids.uid, id },
    );
  expect(
    (
      await dashboard.evaluate((uid) => window.timoza!.read(uid), ids.uid)
    ).data.tasks.filter((t) => ids.taskIds.includes(t.id)),
  ).toHaveLength(2);
});
