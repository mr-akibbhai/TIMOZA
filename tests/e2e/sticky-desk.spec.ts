import { test, expect, type Page, type Locator } from "@playwright/test";
import { openAdvancedTools } from "./readiness";
async function workspace(page: Page, name = "University Tasks") {
  await page
    .getByRole("button", { name: "New workspace", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Workspace name").fill(name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  return page.getByRole("region", { name: `Workspace ${name}`, exact: true });
}
async function task(
  page: Page,
  panel: Locator,
  title: string,
  description = "Prepare OSPF, NAT, PAT and routing lab.",
) {
  await panel.getByRole("button", { name: "Add task", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Task title").fill(title);
  await form.getByLabel("Syllabus", { exact: true }).fill(description);
  await form
    .getByLabel("Checklist, one item per line")
    .fill("Read chapter\nSolve exercises");
  await form.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(form).toBeHidden();
  return page.getByRole("article", {
    name: `Sticky note: ${title}`,
    exact: true,
  });
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await openAdvancedTools(page);
  await expect(
    page.getByRole("heading", { name: "Make room for what matters." }),
  ).toBeVisible();
});

test("independent sticky cards retain full descriptions, modes and checklist history", async ({
  page,
}) => {
  const panel = await workspace(page);
  const description =
    "CSE 326 syllabus: OSPF, NAT, PAT and network routing.\n".repeat(70);
  const first = await task(page, panel, "CSE 326", description);
  const second = await task(page, panel, "Research notes");
  await expect(first.locator(".sticky-preview")).toHaveCSS(
    "text-overflow",
    "ellipsis",
  );
  await first.getByLabel("Display mode for CSE 326").selectOption("expanded");
  await first.getByLabel("Size for CSE 326").selectOption("large");
  await expect(first).toHaveCSS("width", "440px");
  await expect(second).toHaveCSS("width", "320px");
  const scroll = first.getByLabel("Content of CSE 326", { exact: true });
  expect(await scroll.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(
    true,
  );
  await scroll.evaluate((e) => {
    e.scrollTop = e.scrollHeight;
  });
  await expect(first.locator(".sticky-task-header")).toBeVisible();
  await expect(first.locator(".sticky-task-footer")).toBeVisible();
  await first.getByRole("checkbox", { name: "Read chapter" }).check();
  await first.getByRole("button", { name: "CSE 326", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByLabel("Syllabus", { exact: true }),
  ).toHaveValue(description);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  await openAdvancedTools(page);
  await expect(first).toHaveCSS("width", "440px");
  await expect(first.getByLabel("Display mode for CSE 326")).toHaveValue(
    "expanded",
  );
  await expect(
    first.getByRole("checkbox", { name: "Read chapter" }),
  ).toBeChecked();
});

test("rename, move, resize, minimize, close and reopen workspaces without losing tasks", async ({
  page,
  context,
}) => {
  const panel = await workspace(page),
    note = await task(page, panel, "Keep my UUID");
  const originalId = await note.getAttribute("data-testid");
  const rename = panel.getByRole("textbox", {
    name: "Rename workspace University Tasks",
  });
  await rename.fill("Exam Preparation");
  await rename.press("Enter");
  const renamed = page.getByRole("region", {
    name: "Workspace Exam Preparation",
    exact: true,
  });
  const initialWidth = await renamed.evaluate(
    (e) => e.getBoundingClientRect().width,
  );
  await renamed
    .getByRole("button", {
      name: "Resize workspace Exam Preparation",
      exact: true,
    })
    .press("ArrowRight");
  await expect(renamed).toHaveCSS("width", `${initialWidth + 10}px`);
  await renamed
    .getByRole("button", {
      name: "Move workspace Exam Preparation",
      exact: true,
    })
    .press("ArrowDown");
  await expect(renamed).toHaveCSS("top", "10px");
  await context.setOffline(true);
  await renamed
    .getByRole("button", {
      name: "Minimize workspace Exam Preparation",
      exact: true,
    })
    .click();
  await expect(renamed).toHaveCSS("height", "66px");
  await renamed
    .getByRole("button", {
      name: "Restore workspace Exam Preparation",
      exact: true,
    })
    .click();
  await renamed
    .getByRole("button", {
      name: "Close workspace Exam Preparation",
      exact: true,
    })
    .click();
  await expect(renamed).toBeHidden();
  await context.setOffline(false);
  await page.reload();
  await openAdvancedTools(page);
  await page.getByText("Closed notes and workspaces", { exact: true }).click();
  await page
    .getByRole("button", { name: "Reopen Exam Preparation", exact: true })
    .click();
  await expect(note).toBeVisible();
  expect(await note.getAttribute("data-testid")).toBe(originalId);
  await context.setOffline(false);
});

test("moves task cards between independent workspaces and reopens closed notes", async ({
  page,
}) => {
  const first = await workspace(page, "Research"),
    note = await task(page, first, "Shared paper");
  await workspace(page, "Programming");
  const option = page
    .getByRole("group", { name: "Switch workspace" })
    .getByRole("button", { name: "Programming", exact: true });
  const workspaceId = await page
    .getByRole("region", { name: "Workspace Programming", exact: true })
    .getAttribute("data-testid");
  await note
    .getByLabel("Workspace for Shared paper")
    .selectOption(workspaceId!.replace("workspace-", ""));
  await option.click();
  await expect(
    page.getByRole("region", { name: "Workspace Research", exact: true }),
  ).toBeHidden();
  await expect(note).toBeVisible();
  await note
    .getByRole("button", { name: "Close note Shared paper", exact: true })
    .click();
  await expect(note).toBeHidden();
  await page.getByText("Closed notes and workspaces", { exact: true }).click();
  await page
    .getByRole("button", { name: "Reopen Shared paper", exact: true })
    .click();
  await expect(note).toBeVisible();
});

test("pointer drags and resizes only the targeted note", async ({ page }) => {
  const panel = await workspace(page),
    first = await task(page, panel, "Drag this note");
  const other = await task(page, panel, "Leave this note");
  await first.getByRole("button", { name: "Move note Drag this note", exact: true }).scrollIntoViewIfNeeded();
  const box = await first
    .getByRole("button", { name: "Move note Drag this note", exact: true })
    .boundingBox();
  await page.mouse.move(box!.x + 12, box!.y + 12);
  await page.mouse.down();
  await page.mouse.move(box!.x + 52, box!.y + 32, { steps: 6 });
  await page.mouse.up();
  await expect(first).toHaveCSS("left", "40px");
  await expect(first).toHaveCSS("top", "20px");
  const width = await other.evaluate((e) => e.getBoundingClientRect().width);
  await first
    .getByRole("button", { name: "Resize note Drag this note", exact: true })
    .press("ArrowRight");
  await expect(first).toHaveCSS("width", "330px");
  await expect(other).toHaveCSS("width", `${width}px`);
});

for (const width of [375, 390, 430, 768, 1024, 1366, 1920])
  test(`sticky desk is usable without page overflow at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 960 });
    const panel = await workspace(page),
      note = await task(
        page,
        panel,
        "Responsive syllabus",
        "An extensive description. ".repeat(200),
      );
    await note
      .getByLabel("Display mode for Responsive syllabus")
      .selectOption("expanded");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      note.getByRole("button", { name: "Responsive syllabus", exact: true }),
    ).toBeVisible();
    if (width < 768)
      expect(
        await note.evaluate(
          (e) => e.getBoundingClientRect().width < innerWidth,
        ),
      ).toBe(true);
    if (width === 390 || width === 1366)
      await page.screenshot({
        path: test.info().outputPath(`sticky-desk-${width}.png`),
        fullPage: true,
      });
  });
