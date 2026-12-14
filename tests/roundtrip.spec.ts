import { test, expect } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { itemSchema, receiptSchema } from "../src/model.ts";
import { z } from "zod";

async function connect() {
  const client = new Client({ name: "trackie-smoke", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["scripts/mcp.ts"],
      env: { TRACKIE_DB: process.env.TRACKIE_TEST_DB! },
    }),
  );
  return client;
}
async function call(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError, result.content ? JSON.stringify(result.content) : name).not.toBe(true);
  return result.structuredContent;
}
async function mutate(client: Client, name: string, args: Record<string, unknown>) {
  return receiptSchema.parse(await call(client, name, args));
}
const listResult = z.object({ items: itemSchema.array() });
async function list(client: Client, args: Record<string, unknown>) {
  return listResult.parse(await call(client, "trackie_list", args));
}
test("MCP add, browser edit, MCP remove and undo, process restart", async ({ page, request }) => {
  const source = "codex://threads/trackie-smoke-patch";
  const second = "codex://threads/trackie-smoke-replay";
  const input = {
    title: "Checkout retries",
    status: "Review",
    nextAction: "Inspect staging replay",
    thread: source,
  };
  const refused = await request.post("/api/items", {
    headers: { origin: "https://example.com" },
    data: { action: "add", title: "Cross-origin write" },
  });
  expect(refused.status()).toBe(403);
  await page.goto("/");
  await expect(page.getByText("No work here yet.", { exact: false })).toBeVisible();
  const client = await connect();
  let id: string;
  try {
    expect((await client.listTools()).tools.map((tool) => tool.name)).toContain("trackie_add");
    const saved = await mutate(client, "trackie_add", input);
    id = saved.item.id;
    expect(saved.changed).toBe(true);
    expect(
      (await mutate(client, "trackie_add", { ...input, title: "Duplicate thread" })).changed,
    ).toBe(false);
    expect((await mutate(client, "trackie_add", { title: "  checkout  retries  " })).item.id).toBe(
      id,
    );
    const row = page.getByRole("article").filter({ hasText: "Checkout retries" });
    await expect(row).toHaveCount(1);
    await expect(row.getByText("Review", { exact: true })).toBeVisible();
    await expect(row.locator(".w-symbol svg")).toHaveCount(1);
    await row.getByRole("button", { name: "Checkout retries" }).click();
    await expect(row.getByRole("link", { name: "Open Codex thread" })).toHaveAttribute(
      "href",
      source,
    );
    await mutate(client, "trackie_thread", { id, action: "link", thread: second });
    await expect(row.getByRole("link", { name: "Open Codex thread 2" })).toBeVisible();
    await row.getByRole("button", { name: "Edit task" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill("Checkout retry fix");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("button", { name: "Checkout retry fix" })).toBeVisible();
    const found = await list(client, {
      query: "Checkout retry fix",
    });
    expect(found.items.map((item) => item.id)).toEqual([id]);
    expect(
      (await mutate(client, "trackie_visibility", { action: "remove", id })).item.removedAt,
    ).toBeTruthy();
    await expect(page.getByRole("button", { name: "Checkout retry fix" })).toHaveCount(0);
    await page.getByRole("button", { name: "Removed", exact: true }).click();
    await expect(page.getByRole("button", { name: "Checkout retry fix" })).toBeVisible();
    expect(
      (await mutate(client, "trackie_visibility", { action: "restore", id })).item.removedAt,
    ).toBeNull();
    await page.getByRole("button", { name: "Back to my work", exact: true }).click();
    await expect(page.getByRole("button", { name: "Checkout retry fix" })).toBeVisible();
  } finally {
    await client.close();
  }
  const restarted = await connect();
  try {
    const { items } = await list(restarted, {});
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id,
      title: "Checkout retry fix",
      status: "Review",
      threads: [source, second],
    });
    await mutate(restarted, "trackie_thread", { id, action: "unlink", thread: second });
    await mutate(restarted, "trackie_update", { id, status: "Done", nextAction: "" });
    const archive = page.getByRole("button", { name: "Archive Checkout retry fix" });
    await expect(archive).toBeVisible();
    await page
      .getByRole("navigation", { name: "Work filters" })
      .getByRole("button", { name: /^Done/ })
      .click();
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: "Checkout retry fix" })
        .getByText("Done", { exact: true }),
    ).toBeVisible();
    await archive.click();
    await expect(archive).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Archived Checkout retry fix");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(archive).toBeVisible();
    await archive.click();
    await expect(archive).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("No work here yet.", { exact: false })).toBeVisible();
    expect((await list(restarted, { view: "all" })).items).toHaveLength(0);
    expect((await list(restarted, { view: "archived" })).items[0].threads).toEqual([source]);
    await page.getByRole("button", { name: "Archived", exact: true }).click();
    await page.getByRole("button", { name: "Unarchive Checkout retry fix" }).click();
    await expect(page.getByText("No archived work.")).toBeVisible();
    await page.getByRole("button", { name: "Back to my work" }).click();
    await expect(archive).toBeVisible();
  } finally {
    await restarted.close();
  }
});

test("progress tool updates the dashboard and restores task context across turns", async ({
  page,
}) => {
  const { runHook } = await import("../src/tracking-hooks.ts");
  const path = process.env.TRACKIE_TEST_DB!;
  const start = (turn_id: string) =>
    runHook(path, "codex", {
      session_id: "agent-demo",
      turn_id,
      hook_event_name: "UserPromptSubmit",
    });
  const session = JSON.stringify(start("first")).match(/session=([a-f0-9-]+)/)![1];
  const client = await connect();
  try {
    const first = await mutate(client, "trackie_progress", {
      title: "Review the build",
      session,
      now: "Reading CI logs",
      workflow: ["Inspect", "Report"],
      next: "Write report",
    });
    expect(first.item.nextAction).toBe("Report");
    const task_id = first.item.id;
    await page.goto("/");
    const row = page.getByRole("article").filter({ hasText: "Review the build" });
    await expect(row.locator(".w-field")).toHaveText("Inspect");
    await expect(row.getByText("Reading CI logs")).toHaveCount(0);
    await row.getByRole("button", { name: "Review the build" }).click();
    await expect(row.getByText("Reading CI logs")).toBeVisible();
    const saved = await mutate(client, "trackie_progress", {
      task_id,
      session,
      completed: ["Inspect"],
      now: "Writing report",
      next: "Submit report",
    });
    expect(saved.item.progress?.workflow).toEqual(["Inspect", "Report"]);
    await expect(row.getByText("Writing report")).toBeVisible();
    await page.getByText("History", { exact: true }).click();
    await expect(page.getByText("In progress · Reading CI logs")).toBeVisible();
    expect(JSON.stringify(start("second"))).toContain(task_id);
    const result = await mutate(client, "trackie_progress", {
      task_id,
      session,
      status: "done",
      summary: "Report sent",
    });
    expect(result.item.history?.length).toBe(3);
    await expect(row.getByRole("button", { name: "Archive Review the build" })).toBeVisible();
  } finally {
    await client.close();
  }
});

test("MCP returns corrective feedback and accepts a corrected report only once", async () => {
  const client = await connect();
  try {
    const ticket = "https://jira.example.org/browse/ABC-21";
    const first = await mutate(client, "trackie_progress", {
      title: "Publish a comparison",
      workflow: ["Research", "Draft report", "Approve report"],
      currentStep: "Draft report",
      completed: ["Research"],
      now: "Drafting",
      next: "Send report",
      artifacts: [ticket, "Findings.md"],
    });
    expect(first.item.nextAction).toBe("Approve report");
    expect(first.item.progress?.artifacts).toEqual(["Findings.md"]);
    expect(first.item.progress?.references).toEqual([ticket]);
    expect(first.feedback?.join(" ")).toMatch(/Omit next.*references/);
    const task_id = first.item.id;
    const args = {
      task_id,
      status: "review",
      completed: ["Research", "Draft report"],
      currentStep: "Approve report",
      expectedUpdatedAt: first.item.updatedAt,
    };
    const failed = await client.callTool({ name: "trackie_progress", arguments: args });
    expect(failed.isError).toBe(true);
    expect(JSON.stringify(failed.content)).toContain("Provide a question");
    const corrected = await mutate(client, "trackie_progress", {
      ...args,
      question: "Approve this comparison?",
      options: ["Approve", "Revise"],
    });
    expect(corrected.item.status).toBe("Review");
    expect(corrected.item.history).toHaveLength(2);
    await mutate(client, "trackie_visibility", { action: "remove", id: task_id });
  } finally {
    await client.close();
  }
});

test("Foreman shows its full planned lifecycle at intake and keeps worker details inside the row", async ({
  page,
}) => {
  const client = await connect();
  try {
    const first = await mutate(client, "trackie_progress", {
      title: "Measure data transfer performance",
      project: "DEMO-42",
      workflowTemplate: "foreman",
      currentStep: "Research",
      worker: "Researcher",
      now: "Checking the connector and monitoring stack.",
      finding: "The monitoring service collects metrics from each participant.",
    });
    const task_id = first.item.id;
    expect(first.item.progress?.workflow).toEqual([
      "Research",
      "Classification",
      "Plan implementation",
      "Implement changes",
      "Verify integration",
      "Create draft MRs",
      "Independent review",
      "Deliver",
    ]);
    await page.goto("/");
    const row = page.getByRole("article").filter({ hasText: first.item.title });
    await expect(row.locator(".w-field")).toHaveText("Research");
    await expect(row.locator(".w-next")).toHaveText("Classification");
    await expect(row).not.toContainText("Researcher");
    await row.getByRole("button", { name: first.item.title }).click();
    await expect(row.locator(".w-step")).toHaveText(first.item.progress!.workflow);
    await expect(row.getByText("Researcher")).toBeVisible();
    await expect(row.getByText(first.item.progress!.now)).toBeVisible();
    await expect(row.getByText(first.item.progress!.finding!)).toBeVisible();
    await expect(row.locator(".w-planlabel")).toContainText("7 planned");
    for (const width of [989, 375]) {
      await page.setViewportSize({ width, height: 1078 });
      expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (process.env.TRACKIE_PLAN_SHOT)
        await page
          .locator("#workview")
          .screenshot({ path: process.env.TRACKIE_PLAN_SHOT + "-" + width + ".png" });
    }
    const revised = await mutate(client, "trackie_progress", {
      task_id,
      workflowTemplate: "foreman-duplicate",
      completed: ["Research", "Classification"],
      currentStep: "Verify existing implementation",
      now: "Comparing the existing work with the request.",
      worker: "Researcher",
    });
    await expect(row.locator(".w-step")).toHaveText(revised.item.progress!.workflow);
    await expect(row.locator(".w-field")).toHaveText("Verify existing implementation");
    await expect(row.getByText("Create draft MRs")).toHaveCount(0);
    await expect(row.getByText(first.item.progress!.finding!)).toHaveCount(0);
    await mutate(client, "trackie_visibility", { action: "remove", id: task_id });
  } finally {
    await client.close();
  }
});

test("dashboard saves, links, removes and restores work", async ({ page }) => {
  const title = "Dashboard link check";
  const url = "codex://threads/dashboard-link-check";
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Add work").click();
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  await page.getByRole("combobox", { name: "Status" }).selectOption("Waiting");
  await button("Save item").click();
  await expect(page.getByRole("status")).toContainText("Added " + title);
  await button(title).click();
  await button("Link thread").click();
  await page.getByLabel("Codex thread link").fill(url);
  await page.locator("form").getByRole("button", { name: "Link thread" }).click();
  const link = page.getByRole("link", { name: "Open Codex thread" });
  await expect(link).toHaveAttribute("href", url);
  await button("Unlink").click();
  await expect(link).toHaveCount(0);
  await button("Edit task").click();
  await button("Remove from list").click();
  await expect(button(title)).toHaveCount(0);
  await button("Undo").click();
  await expect(page.getByRole("status")).toContainText("Restored " + title);
  await expect(button(title)).toBeVisible();
});
