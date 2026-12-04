import { expect, type Locator, type Page } from "@playwright/test";

export async function createNote(page: Page, name: string) {
  await page.getByRole("button", {name:"Create New Note", exact:true}).click();
  const unnamed=page.getByRole("region",{name:"Task note Untitled Note",exact:true});
  await unnamed.getByRole("button",{name:"Note options"}).click();
  await page.getByLabel("Note name",{exact:true}).fill(name);
  await page.getByRole("button",{name:"Save note"}).click();
  const note=page.getByRole("region",{name:"Task note "+name,exact:true});
  await expect(note).toBeVisible();
  return note;
}

export async function addNoteTask(page: Page, note: Locator, name: string, syllabus = "", deadline = "2027-12-01T18:00") {
  const add = note.locator(".paper-drag-strip").getByRole("button", { name: "Add Task", exact: true });
  await expect(add).toHaveAttribute("title", "Add Task");
  await add.click();
  const editor=page.getByRole("dialog",{name:"Create New Task",exact:true});
  const title = editor.getByRole("textbox", { name: "Task title", exact: true });
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("");
  await title.fill(name);
  await editor.getByLabel("Syllabus (optional)",{exact:true}).fill(syllabus);
  await editor.getByLabel(/^Deadline/).fill(deadline);
  await editor.getByRole("button",{name:"Create task",exact:true}).click();
  await expect(editor).toBeHidden();
  return note.locator(".paper-task").filter({has:page.getByRole("heading",{name,exact:true})});
}
