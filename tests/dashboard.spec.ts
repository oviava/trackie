import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import type { Item } from "../src/model";

function task(): Item {
  return {
    id: randomUUID(),
    status: "Review",
    title: "Check changes",
    threads: ["codex://threads/" + randomUUID()],
    nextAction: "Confirm",
    updatedAt: "2026-01-01T10:00:00.000Z",
    removedAt: null,
  };
}

test("a refreshed row keeps the editor draft and its original revision", async ({ page }) => {
  const initial = task();
  let current = initial;
  await page.route("**/api/items?*", (route) => route.fulfill({ json: [current] }));
  await page.route("**/api/items", (route) =>
    route.fulfill({ status: 409, json: { error: "Revision conflict" } }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: initial.title }).click();
  await page.getByRole("button", { name: "Edit task" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("My unsaved title");
  current = { ...initial, title: "Updated elsewhere", updatedAt: "2026-01-01T10:01:00.000Z" };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: current.title })).toBeVisible();

  const post = page.waitForRequest((request) => request.method() === "POST");
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await post).postDataJSON()).toMatchObject({
    action: "update",
    title: "My unsaved title",
    id: initial.id,
    expectedUpdatedAt: initial.updatedAt,
  });
  await expect(page.getByRole("alert")).toContainText("Revision conflict");
  await expect(title).toHaveValue("My unsaved title");
});

test("a stale reply needs confirmation and an unconfirmed send keeps the draft", async ({
  page,
}) => {
  const item = task();
  const attempts: Array<unknown> = [];
  await page.route("**/api/items?*", (route) => route.fulfill({ json: [item] }));
  await page.route("**/api/items", (route) => {
    attempts.push(route.request().postDataJSON());
    return route.fulfill({ json: { result: "unknown" } });
  });
  await page.goto("/?reply=" + item.id);
  const draft = page.getByRole("textbox", { name: "Message to Codex" });
  await draft.fill("Proceed");
  item.updatedAt = "2026-01-01T10:01:00.000Z";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const send = page.getByRole("button", { name: "Send to Codex" });
  await expect(page.getByRole("alert")).toContainText("This task changed");
  await expect(send).toBeDisabled();
  await page.getByRole("button", { name: "Keep draft for this update" }).click();
  await send.click();
  await expect(page.getByRole("alert")).toContainText("Delivery is unconfirmed");
  await expect(draft).toHaveValue("Proceed");
  expect(attempts).toEqual([
    expect.objectContaining({
      action: "sendToCodex",
      expectedUpdatedAt: item.updatedAt,
      message: "Proceed",
      thread: item.threads[0],
    }),
  ]);
});

test("the removed list starts with fresh filters and recovers after a refresh error", async ({
  page,
}) => {
  const item = task();
  const removed = { ...task(), title: "Archived", removedAt: item.updatedAt };
  let offline = true;
  await page.route("**/api/items?view=all", (route) => route.fulfill({ json: [item] }));
  await page.route("**/api/items?view=removed", (route) =>
    offline ? route.fulfill({ status: 503 }) : route.fulfill({ json: [removed] }),
  );
  await page.goto("/");
  const search = page.getByLabel("Search tasks");
  await search.fill("Check");
  await expect(page.getByRole("button", { name: item.title })).toBeVisible();
  await page.getByRole("button", { name: "Removed", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Could not refresh");
  await expect(search).toHaveValue("");
  await expect(page.getByRole("article")).toHaveCount(0);
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByRole("article").getByRole("button", { name: removed.title }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to my work" }).click();
  await expect(page.getByRole("button", { name: item.title })).toBeVisible();
  await expect(page.getByRole("article").getByRole("button", { name: removed.title })).toHaveCount(
    0,
  );
});
