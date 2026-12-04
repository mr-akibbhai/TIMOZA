import { expect, type ElectronApplication, type Page } from "@playwright/test";
export const paperPages = (app: ElectronApplication) => app.windows().filter((p) => p.url().includes("#workspace="));
export const paperSnapshot = (controller: Page) => controller.evaluate(async () => window.timoza!.read((await window.timoza!.currentAccount())!));
export async function paperHistory(controller: Page, id: string) {
  await controller.evaluate(async (id) => window.timoza!.history((await window.timoza!.currentAccount())!, id), id);
  await expect(controller.getByRole("heading", { name: "My Tasks", exact: true })).toBeVisible();
}
export async function paperOptions(note: Page) {
  await note.getByRole("button", { name: "Note options", exact: true }).click();
  await note.getByText("Manage note", { exact: true }).click();
}
export async function makePaperNote(app: ElectronApplication, controller: Page, name: string) {
  const existing = new Set(paperPages(app).map((p) => p.url()));
  await controller.getByRole("button", { name: "Create New Note", exact: true }).click();
  await expect.poll(() => paperPages(app).filter((p) => !existing.has(p.url())).length).toBe(1);
  const page = paperPages(app).find((p) => !existing.has(p.url()))!, id = page.url().split("#workspace=")[1];
  await page.getByRole("button", { name: "Note options", exact: true }).click();
  await page.getByLabel("Note name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect.poll(async () => (await paperSnapshot(controller)).data.workspaces.find((w) => w.id === id)?.name).toBe(name);
  return { page, id };
}
export async function addPaperTask(_controller: Page, note: Page, title: string, description = "A clear next step", deadline = "2027-12-01T18:00") {
  await note.getByRole("button", { name: "Add Task", exact: true }).click();
  const editor = note.getByRole("dialog", { name: "Create New Task", exact: true });
  await editor.getByLabel("Task title", { exact: true }).fill(title); await editor.getByLabel("Syllabus (optional)", { exact: true }).fill(description);
  await editor.getByLabel("Deadline", { exact: false }).fill(deadline);
  await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
  await expect(note.getByRole("heading", { name: title, exact: true, level: 3 })).toBeVisible();
}
