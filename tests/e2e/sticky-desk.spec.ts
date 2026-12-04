import {expect, test} from "@playwright/test";
import {addNoteTask, createNote} from "./note-helpers";

test("moves a task through Edit without changing its identity or syllabus", async ({page})=>{
  await page.goto("/");
  const source=await createNote(page,"Source");
  const personal=await createNote(page,"Personal");
  const task=await addNoteTask(page,source,"Move me","Retain the original syllabus");
  const id=await task.getAttribute("data-testid");
  await task.getByRole("button",{name:"Edit Move me"}).click();
  const editor=page.getByRole("dialog",{name:"Edit Task"});
  await editor.getByText("Task actions and activity").click();
  await editor.getByLabel("Move to note").selectOption({label:"Personal"});
  await expect(editor).toBeHidden();
  await expect(source.getByTestId(id!)).toHaveCount(0);
  await expect(personal.getByTestId(id!)).toContainText("Retain the original syllabus");
  await page.reload();
  await expect(personal.getByTestId(id!)).toBeVisible();
});
