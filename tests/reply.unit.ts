import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../src/store.ts";

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "trackie-send-"));
  const store = openStore(join(dir, "tasks.sqlite"));
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const thread = "codex://threads/" + randomUUID();
  const { item } = store.apply({ action: "add", thread, title: "Library", status: "Needs input" });
  const request = {
    requestId: randomUUID(),
    id: item.id,
    action: "sendToCodex",
    expectedUpdatedAt: item.updatedAt,
    thread,
    message: "Use Keycloak",
  };
  return { store, request };
}
void test("a reply is delivered once, only to the linked UUID, with a matching revision", async (t) => {
  const { store, request } = fixture(t);
  let sent = 0;
  const queue = async (id: string, text: string) => {
    sent++;
    assert.equal(id, request.thread.slice(16));
    assert.equal(text, request.message);
    return "queued" as const;
  };
  for (const args of [
    { thread: "codex://threads/" + randomUUID() },
    { thread: "https://chatgpt.com/codex/tasks/abc" },
    { thread: "codex://threads/abc" },
    { message: "  " },
    { expectedUpdatedAt: new Date(0).toISOString() },
  ]) {
    await assert.rejects(store.sendToCodex({ ...request, ...args }, queue));
  }
  assert.equal(sent, 0);
  const promise = store.sendToCodex(request, queue);
  await assert.rejects(store.sendToCodex({ ...request, requestId: randomUUID() }, queue));
  assert.equal((await promise).result, "queued");
  assert.equal((await store.sendToCodex(request, queue)).result, "queued");
  await assert.rejects(store.sendToCodex({ ...request, message: "Different" }, queue));
  assert.equal(sent, 1);
  assert.equal(store.list()[0].status, "Waiting");
  assert.equal(store.list()[0].progress?.now, "Reply queued");
});
void test("no fabricated success on command failures and no overwrite of a newer agent report", async (t) => {
  const { store, request } = fixture(t);
  for (const result of ["unavailable", "unknown"] as const) {
    assert.equal((await store.sendToCodex(request, async () => result)).result, result);
    assert.equal(store.list()[0].status, "Needs input");
  }
  const retry = {
    ...request,
    requestId: randomUUID(),
    expectedUpdatedAt: store.list()[0].updatedAt,
  };
  const res = await store.sendToCodex(retry, async () => {
    store.progress({ task_id: request.id, status: "in_progress", now: "Comparing providers" });
    return "warning";
  });
  assert.equal(res.result, "warning");
  assert.equal(store.list()[0].progress?.now, "Comparing providers");
});
