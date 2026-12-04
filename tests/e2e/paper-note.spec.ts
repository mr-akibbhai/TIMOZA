import { expect, test } from "@playwright/test";
import { addNoteTask, createNote } from "./note-helpers";

test.beforeEach(async ({page}) => {await page.goto("/"); await expect(page.getByRole("heading",{name:"Your notes"})).toBeVisible();});

test("notes preserve separate countdowns and task identity after editing and undo", async ({page}) => {
  const note=await createNote(page,"Study");
  const one=await addNoteTask(page,note,"Python","Functions\nClasses","2027-12-01T10:00");
  const two=await addNoteTask(page,note,"Assignment","Introduction\nReferences","2027-12-05T18:00");
  const id=await one.getAttribute("data-testid");
  expect(await one.locator(".paper-countdown").getAttribute("data-deadline")).not.toBe(await two.locator(".paper-countdown").getAttribute("data-deadline"));
  await one.getByRole("button",{name:"Edit Python"}).click();
  const editor=page.getByRole("dialog",{name:"Edit Task"});
  await editor.getByLabel("Syllabus (optional)",{exact:true}).fill("Functions revised\nClasses preserved");
  await editor.getByRole("button",{name:"Save changes"}).click();
  await expect(two.locator(".paper-syllabus-text")).toHaveText("Introduction\nReferences");
  const completed = one.getByRole("checkbox", { name: "Completed: Python" });
  await expect(completed).not.toBeChecked();
  await expect(one.getByRole("button", { name: "Done", exact: true })).toHaveCount(0);
  await completed.check();
  await expect(note.locator(".paper-task").last()).toHaveAttribute("data-testid",id!);
  await expect(completed).toBeChecked();
  await completed.uncheck();
  await expect(note.locator(".paper-task").first()).toHaveAttribute("data-testid",id!);
  const second=await createNote(page,"Personal");
  await addNoteTask(page,second,"Reading","Chapter one");
  await expect(second.getByRole("heading", { name: "Reading", exact: true })).toBeVisible();
  await expect(note.getByRole("heading", { name: "Reading", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(note.locator(".paper-task")).toHaveCount(2);
  await expect(second.locator(".paper-task")).toHaveCount(1);
  await expect(note.getByTestId(id!).locator(".paper-syllabus-text")).toHaveText("Functions revised\nClasses preserved");
});

for (const width of [375, 390, 430, 768, 1024, 1366, 1920]) test("notes remain readable at "+width+"px without overlap", async ({page}, info) => {
  await page.setViewportSize({width,height:960});
  const note=await createNote(page,"Syllabus");
  await expect(note.locator(".paper-scroll").getByRole("button", { name: "Add Task", exact: true })).toHaveCount(0);
  const header = note.locator(".paper-drag-strip");
  expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const first=await addNoteTask(page,note,"Task one","An independent multiline syllabus.\n".repeat(30),"2027-12-01T12:00");
  const second=await addNoteTask(page,note,"Task two","Syllabus two","2027-12-02T12:00");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const heading = first.locator(".paper-task-heading");
  const checkbox = heading.getByRole("checkbox", { name: "Completed: Task one" });
  await expect(checkbox).toBeVisible();
  const titleBounds = await heading.getByRole("heading").boundingBox();
  const checkboxBounds = await checkbox.boundingBox();
  expect(checkboxBounds!.x).toBeGreaterThanOrEqual(titleBounds!.x + titleBounds!.width);
  await expect(first.getByRole("button", { name: "Edit Task one" })).toBeVisible();
  await expect(first.getByRole("button", { name: "Change deadline for Task one" })).toBeVisible();
  const bottom=await first.evaluate(e=>e.getBoundingClientRect().bottom);
  expect(await second.evaluate(e=>e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom);
  await expect(note.getByRole("button",{name:"Open My Tasks"})).toBeVisible();
  if ([390,1366].includes(width)) await page.screenshot({path:info.outputPath("note-"+width+".png"),fullPage:true});
});
