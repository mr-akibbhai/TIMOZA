import { expect, type ElectronApplication, type Page } from "@playwright/test";
export const paperPages = (app: ElectronApplication) => app.windows().filter((p) => p.url().includes("#workspace="));
export const paperSnapshot = (controller: Page) => controller.evaluate(async () => window.timoza!.read((await window.timoza!.currentAccount())!));
export async function paperHistory(controller: Page, id: string) {
  await controller.evaluate(async (id) => window.timoza!.history((await window.timoza!.currentAccount())!, id), id);
  await expect(controller.getByLabel("Current note", { exact: true })).toHaveValue(id);
}
export async function paperOptions(controller: Page, id: string) {
  await paperHistory(controller, id);
  if (!await controller.getByLabel("Note title", { exact: true }).isVisible()) await controller.locator(".previous-note-tools > summary").click();
}
export async function makePaperNote(app: ElectronApplication, controller: Page, name: string) {
  const existing = new Set(paperPages(app).map((p) => p.url()));
  await controller.getByRole("button", { name: "Create New Note", exact: true }).click();
  const dialog = controller.getByRole("dialog", { name: "Create New Note", exact: true });
  await dialog.getByLabel("Note Name (Optional)", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Create Note", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => paperPages(app).filter((p) => !existing.has(p.url())).length).toBe(1);
  const page = paperPages(app).find((p) => !existing.has(p.url()))!, id = page.url().split("#workspace=")[1];
  await paperOptions(controller, id);
  await controller.getByLabel("Note title", { exact: true }).fill(name); await controller.getByLabel("Note title", { exact: true }).press("Tab");
  await expect.poll(async () => (await paperSnapshot(controller)).data.workspaces.find((w) => w.id === id)?.name).toBe(name);
  return { page, id };
}
export async function addPaperTask(controller: Page, note: Page, title: string, description = "A clear next step", deadline = "2027-12-01T18:00") {
  await note.getByRole("button", { name: "Open Previous Tasks", exact: true }).click();
  await controller.getByRole("button", { name: "Add to This Note", exact: true }).click();
  const editor = controller.getByRole("dialog", { name: "Make room for what matters", exact: true });
  await editor.getByLabel("Task title", { exact: true }).fill(title); await editor.getByLabel("Syllabus", { exact: true }).fill(description);
  await editor.getByLabel("Deadline", { exact: false }).fill(deadline);
  await editor.getByRole("button", { name: "Create task", exact: true }).click(); await expect(editor).toBeHidden();
  await expect(note.getByRole("button", { name: `Task actions: ${title}`, exact: true })).toBeVisible();
}
