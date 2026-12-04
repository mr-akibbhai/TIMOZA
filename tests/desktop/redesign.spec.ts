import { _electron as electron, expect, test } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";

test("creates a native note, adds a task there, and opens My Tasks with the note menu", async ({}, info) => {
  const profile = await mkdtemp(info.outputPath("profile-"));
  const executable = process.env.TIMOZA_PACKAGED === "1" ? process.env.TIMOZA_TEST_EXECUTABLE : undefined;
  const app = await electron.launch({
    ...executable ? {executablePath: resolve(executable), args: []} : {args: [resolve("apps/desktop")]},
    env: {...process.env, TIMOZA_TEST:"1", TIMOZA_TEST_DATA:profile},
  });
  try {
    await waitForInitialDocument(app);
    const dashboard = app.windows().find(p => p.url().startsWith("file:") && !p.url().includes("#"))!;
    await expect(dashboard.getByRole("heading",{name:"Your notes"})).toBeVisible();
    await dashboard.getByRole("button",{name:"Create New Note"}).click();
    await expect.poll(() => app.windows().filter(p=>p.url().includes("#workspace=")).length).toBe(1);
    const note = app.windows().find(p=>p.url().includes("#workspace="))!;
    const header = note.locator(".paper-drag-strip");
    const workspaceId = new URLSearchParams(new URL(note.url()).hash.slice(1)).get("workspace");
    expect(workspaceId).toBeTruthy();
    const account = await dashboard.evaluate(() => window.timoza!.currentAccount());
    await note.evaluate(({ account, workspaceId }) =>
      window.timoza!.workspacePreferences(account!, workspaceId!, { mode: "compact" }),
    { account, workspaceId });
    expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const add = header.getByRole("button", { name: "Add Task", exact: true });
    await expect(add).toHaveAttribute("title", "Add Task");
    await add.click();
    const form = note.getByRole("dialog",{name:"Create New Task"});
    const title = form.getByRole("textbox", { name: "Task title", exact: true });
    await expect(title).toBeFocused();
    await expect(title).toHaveValue("");
    await title.fill("Native task");
    await form.getByLabel(/^Deadline/).fill("2027-12-20T12:00");
    await form.getByRole("button",{name:"Create task",exact:true}).click();
    await expect(note.getByRole("heading",{name:"Native task"})).toBeVisible();
    await note.getByRole("button",{name:"Open My Tasks"}).click();
    await expect(dashboard.getByRole("heading",{name:"My Tasks"})).toBeVisible();
    await expect(dashboard.getByRole("heading",{name:"Native task"})).toBeVisible();
    await note.getByRole("button",{name:"Minimize TIMOZA window"}).click();
    await expect.poll(() => app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes("#workspace="))?.isMinimized())).toBe(true);
  } finally { await app.close(); }
});
