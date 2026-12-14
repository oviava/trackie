import { test, expect } from "@playwright/test";
import type { Item, Status } from "../src/model";

test("the work overview filters, shows steps, expands history and folds completed items", async ({
  page,
}) => {
  const data = (["Needs input", "In progress", "Waiting", "Done"] satisfies Array<Status>).map(
    (status, i): Item => ({
      status,
      id: String(i),
      title: ["Choose a library", "Fix timeouts", "Monitor the build", "Report"][i],
      threads: [],
      nextAction: "Open MR",
      updatedAt: new Date().toISOString(),
      removedAt: null,
      progress: {
        agent: i === 0 ? "Other" : "Codex",
        project: "API",
        now: "Test",
        workflow: ["Analyze", "Implement", "Test", "Publish"],
        completed: ["Analyze", "Implement"],
        currentStep: "Test",
        note: "Review and tests are running",
        question: "",
        summary: "",
        artifacts: [],
      },
      history: [
        { status, at: new Date().toISOString(), now: "Test started", note: "", next: "Publish" },
      ],
    }),
  );
  await page.route("**/api/items?*", (route) => route.fulfill({ json: data }));
  await page.goto("/");
  const tasks = page.getByRole("article");
  await expect(tasks).toHaveCount(4);
  await expect(page.getByRole("button", { name: /^Archive / })).toHaveCount(1);
  const archive = page.getByRole("button", { name: "Archive Report" });
  await archive.hover();
  await expect(page.getByRole("button", { name: "Report", exact: true })).toBeVisible();
  await expect(page.locator(".w-shortcut")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const first = page.getByRole("button", { name: "Fix timeouts" });
  await expect(first.locator(".w-pips i")).toHaveCount(4);
  await expect(first.locator(".past")).toHaveCount(2);
  await expect(first.locator(".present")).toHaveCount(1);
  await first.click();
  await expect(page.locator('[aria-current="step"]')).toHaveText("Test");
  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByText("In progress · Test started")).toBeVisible();
  await page.getByRole("button", { name: /^Needs you/ }).click();
  await expect(tasks).toHaveCount(1);
  await page.getByRole("button", { name: /^All/ }).click();
  const group = page.getByRole("button", { name: /Done · 1/ });
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await group.click();
  await expect(tasks).toHaveCount(3);
  await group.click();
  await expect(tasks).toHaveCount(4);
  await page.getByLabel("Filter by agent").selectOption("Codex");
  await expect(tasks).toHaveCount(3);
  await page.getByLabel("Search tasks").fill("timeouts");
  await expect(tasks).toHaveCount(1);
  await first.click();
  for (const width of [320, 390, 720, 1024]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.locator("#workview").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
});

test("a legacy review shows the same next step in both views and hides references", async ({
  page,
}) => {
  const ticket = "https://jira.example.org/browse/ABC-101";
  const row: Item = {
    status: "Review",
    id: "legacy",
    title: "Connector work",
    threads: ["codex://threads/00000000-0000-4000-8000-000000000001"],
    nextAction: "Merge after callback verification",
    updatedAt: new Date().toISOString(),
    removedAt: null,
    progress: {
      now: "Committed two patches",
      currentStep: "Review patches",
      workflow: [
        "Analyze",
        "Implement",
        "Review patches",
        "Open both MRs",
        "Check CI",
        "Verify callback",
        "Merge",
        "QA",
      ],
      completed: ["Analyze", "Implement"],
      note: "",
      question: "Approved?",
      summary: "",
      artifacts: [ticket, "Provider 1234567"],
      references: ["Internal review notes"],
    },
  };
  await page.route("**/api/items?*", (route) => route.fulfill({ json: [row] }));
  await page.goto("/");
  const button = page.getByRole("button", { name: row.title });
  await expect(button.locator(".w-field")).toHaveText("Review patches");
  await expect(button.locator(".w-next")).toHaveText("Open both MRs");
  await button.click();
  await expect(page.locator(".w-upcoming")).toHaveText("Open both MRs");
  await expect(page.getByText(row.nextAction)).toHaveCount(0);
  const outputs = page.getByRole("group", { name: "Outputs" });
  await expect(outputs).toContainText("Provider 1234567");
  await expect(outputs).not.toContainText("ABC-101");
  await expect(page.getByRole("group", { name: "References" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "ABC-101" })).toHaveCount(0);
  await expect(page.getByText("Internal review notes")).toHaveCount(0);
  const reply = page.getByRole("region", { name: "Reply to Codex" });
  await expect(reply.getByRole("link")).toHaveAttribute("href", row.threads[0]);
  await expect(page.locator(`a[href="${row.threads[0]}"]`)).toHaveCount(1);
  const workflow = page.getByRole("group", { name: "Workflow" });
  expect((await workflow.boundingBox())!.x).toBeGreaterThan((await reply.boundingBox())!.x);
  await expect(page.locator(".w-step")).toHaveText(row.progress!.workflow);
  await page.getByRole("button", { name: "Show fewer steps" }).click();
  await expect(page.locator(".w-step")).toHaveText(["Review patches", "Open both MRs"]);
  await page.getByRole("button", { name: "Show all steps" }).click();
  await expect(page.locator(".w-step")).toHaveText(row.progress!.workflow);
  await page.setViewportSize({ width: 360, height: 800 });
  const composer = (await reply.boundingBox())!;
  expect((await workflow.boundingBox())!.y).toBeGreaterThanOrEqual(composer.y + composer.height);
  expect(await page.locator("#workview").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
