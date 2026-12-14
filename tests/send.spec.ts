import { test, expect } from "@playwright/test";
import { openStore } from "../src/store";
import { readFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

test("explicit send delivers the edited choice to the selected thread via a stub CLI", async ({
  page,
  request,
}) => {
  const file = process.env.TRACKIE_TEST_DB!;
  const db = openStore(file);
  const id1 = randomUUID(),
    id2 = randomUUID();
  const { item } = db.progress({
    title: "Compare auth libraries",
    agent: "Codex",
    project: "Identity",
    status: "needs_input",
    now: "Choose a library",
    question: "Which library should I prototype?",
    options: ["Use Auth.js", "Use Keycloak", "Compare both in code"],
    next: "Build a prototype",
    workflow: ["Compare", "Your choice", "Prototype"],
    completed: ["Compare"],
  });
  try {
    for (const key of [id1, id2])
      db.apply({ id: item.id, action: "link", thread: "codex://threads/" + key });
    const calls = () =>
      existsSync(file + ".calls")
        ? readFileSync(file + ".calls", "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : [];
    const initialCount = calls().length;
    const body = {
      action: "sendToCodex",
      requestId: randomUUID(),
      id: item.id,
      thread: "codex://threads/" + id2,
      message: "bad",
      expectedUpdatedAt: db.list({ query: item.id })[0].updatedAt,
    };
    const cross = await request.post("/api/items", {
      data: body,
      headers: { "X-Trackie-Action": "explicit-reply", Origin: "https://example.com" },
    });
    expect(cross.status()).toBe(403);
    const missing = await request.post("/api/items", {
      data: body,
      headers: { Origin: "http://127.0.0.1:14317" },
    });
    expect(missing.status()).toBe(403);
    await page.goto("/?reply=" + item.id);
    await page.getByRole("button", { name: "Use Keycloak" }).click();
    const draft = page.getByRole("textbox", { name: "Message to Codex" });
    await expect(draft).toHaveValue("Use Keycloak");
    const send = page.getByRole("button", { name: "Send to Codex" });
    await expect(send).toBeDisabled();
    await page
      .getByRole("combobox", { name: "Send to", exact: true })
      .selectOption("codex://threads/" + id2);
    await expect(page.getByRole("link", { name: "Open Codex thread 1" })).toHaveAttribute(
      "href",
      "codex://threads/" + id1,
    );
    await expect(page.getByRole("link", { name: "Open Codex thread 2" })).toHaveAttribute(
      "href",
      body.thread,
    );
    if (process.env.TRACKIE_SCREENSHOT)
      await page.locator("#workview").screenshot({ path: process.env.TRACKIE_SCREENSHOT });
    const text = "Use Keycloak.\nKeep `sample` and $PROJECT literal.";
    await draft.fill(text);
    await draft.press("Enter");
    expect(calls()).toHaveLength(initialCount);
    await draft.fill(text);
    await expect(send).toBeEnabled();
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.locator("#workview").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await send.click();
    await expect(page.getByRole("status")).toContainText("Reply queued in Codex.");
    expect(calls().slice(initialCount)).toEqual([
      ["queue", "--thread", id2, "--message=" + text, "--resume"],
    ]);
    expect(db.list({ query: item.id })[0].status).toBe("Waiting");
  } finally {
    db.apply({ action: "remove", id: item.id });
    db.close();
  }
});
