import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { waitForInitialDocument } from "./readiness";
import { makePaperNote, addPaperTask, paperPages, paperSnapshot } from "./paper-helpers";

let app: ElectronApplication, dashboard: Page;
test.beforeEach(async ({}, info) => {
  const profile=await mkdtemp(info.outputPath("profile-"));
  const executable=process.env.TIMOZA_PACKAGED === "1" ? process.env.TIMOZA_TEST_EXECUTABLE : undefined;
  app=await electron.launch({...executable ? {executablePath:resolve(executable),args:[]} : {args:[resolve("apps/desktop")]},
    env:{...process.env,TIMOZA_TEST:"1",TIMOZA_TEST_DATA:profile}});
  await waitForInitialDocument(app);
  dashboard=app.windows().find(p=>p.url().startsWith("file:")&&!p.url().includes("#"))!;
  await expect(dashboard.getByRole("heading",{name:"Your notes"})).toBeVisible();
});
test.afterEach(async()=>{await app?.close();});

test("one native note retains separate syllabuses and countdowns",async({},info)=>{
  const note=await makePaperNote(app,dashboard,"Study");
  await addPaperTask(dashboard,note.page,"First","First syllabus\nSecond line","2027-12-01T13:00");
  await addPaperTask(dashboard,note.page,"Second","Different syllabus","2027-12-01T18:00");
  expect(paperPages(app)).toHaveLength(1);
  const cards=note.page.locator(".paper-task");
  await expect(cards.locator(".paper-syllabus-text")).toHaveText(["First syllabus\nSecond line","Different syllabus"]);
  const deadlines=await cards.locator(".paper-countdown").evaluateAll(items=>items.map(i=>i.getAttribute("data-deadline")));
  expect(new Set(deadlines).size).toBe(2);
  for(const button of ["Minimize TIMOZA window","Hide TIMOZA window","Open My Tasks","Add Task"])
    await expect(note.page.getByRole("button",{name:button,exact:true})).toBeVisible();
  await note.page.screenshot({path:info.outputPath("native-note.png")});
});

test("a stale native editor keeps its draft and refuses to overwrite a newer syllabus",async()=>{
  const note=await makePaperNote(app,dashboard,"Study");
  await addPaperTask(dashboard,note.page,"Editable","Original");
  await note.page.getByRole("button",{name:"Edit Editable"}).click();
  const dialog=note.page.getByRole("dialog",{name:"Edit Task"});
  await dialog.getByLabel("Syllabus (optional)").fill("Unsaved draft");
  const snapshot=await paperSnapshot(dashboard), task=snapshot.data.tasks[0];
  await dashboard.evaluate(({uid,task})=>window.timoza!.execute(uid,{type:"syllabus",id:task.id,text:"Newest syllabus",expectedVersion:task.version}),{uid:snapshot.userId,task});
  await dialog.getByRole("button",{name:"Save changes"}).click();
  await expect(dialog.getByRole("alert")).toContainText("This task changed");
  await expect(dialog.getByLabel("Syllabus (optional)")).toHaveValue("Unsaved draft");
  expect((await paperSnapshot(dashboard)).data.tasks[0]).toMatchObject({id:task.id,description:"Newest syllabus"});
});
