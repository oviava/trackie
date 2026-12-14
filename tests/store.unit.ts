import { test } from "node:test";
import assert from "node:assert/strict";
import * as Effect from "effect/Effect";
import * as TestClock from "effect/testing/TestClock";
import { Store } from "../src/store.ts";
import { receiptSchema } from "../src/model.ts";

void test("writes advance revisions with a frozen clock and keep full completion summaries", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* Store;
      const { item } = yield* store.progress({ title: "Clock test", now: "Checking" });
      assert.equal(item.updatedAt, "1970-01-01T00:00:00.000Z");
      const updated = yield* store.apply({ action: "update", id: item.id, title: "Revised" });
      assert.equal(updated.item.updatedAt, "1970-01-01T00:00:00.001Z");
      const summary = "a".repeat(1000);
      const done = yield* store.progress({ task_id: item.id, status: "done", summary });
      assert.equal(done.item.updatedAt, "1970-01-01T00:00:00.002Z");
      assert.equal(receiptSchema.parse(done).item.progress?.now, summary);
      const again = yield* store.progress({ task_id: item.id, status: "done", summary });
      assert.equal(again.changed, false);
    }).pipe(Effect.provide(Store.layer(":memory:")), Effect.provide(TestClock.layer())),
  );
});

void test("a failed transaction returns a typed error and leaves the store usable", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* Store;
      yield* store.apply({ action: "add", title: "First" });
      const { item } = yield* store.apply({ action: "add", title: "Second" });
      const error = yield* Effect.flip(
        store.apply({ action: "update", id: item.id, title: "First" }),
      );
      assert.equal(error._tag, "WorkItemError");
      assert.equal(error.message, "An active item already uses that title.");
      const [unchanged] = yield* store.list({ query: "Second" });
      assert.equal(unchanged.updatedAt, item.updatedAt);
      const result = yield* store.apply({ action: "update", id: item.id, title: "Third" });
      assert.equal(result.item.title, "Third");
    }).pipe(Effect.provide(Store.layer(":memory:"))),
  );
});

void test("archiving requires a current Done row and keeps the original work intact", async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* Store;
      const { item } = yield* store.apply({
        action: "add",
        title: "Check release",
        thread: "codex://threads/release",
      });
      const id = item.id;
      const archive = (expectedUpdatedAt: string) =>
        store.apply({ action: "archive", id, expectedUpdatedAt });
      assert.match((yield* Effect.flip(archive(item.updatedAt))).message, /Only Done/);
      const { item: done } = yield* store.progress({
        task_id: id,
        status: "done",
        summary: "Ready",
      });
      assert.match((yield* Effect.flip(archive(item.updatedAt))).message, /changed/);
      const { item: archived } = yield* archive(done.updatedAt);
      assert.ok(archived.archivedAt);
      assert.deepEqual(archived.history, done.history);
      assert.deepEqual(archived.threads, done.threads);
      assert.deepEqual(archived.progress, done.progress);
      for (const view of ["all", "active", "removed"])
        assert.deepEqual(yield* store.list({ view }), []);
      assert.deepEqual(yield* store.list({ view: "archived" }), [archived]);
      const again = yield* store.progress({
        task_id: id,
        status: "done",
        summary: "Ready to ship",
      });
      assert.equal(again.item.archivedAt, archived.archivedAt);
      const resumed = yield* store.progress({
        task_id: id,
        status: "in_progress",
        now: "Check again",
      });
      assert.equal(resumed.item.archivedAt, null);
      assert.deepEqual(yield* store.list(), [resumed.item]);
      assert.deepEqual(yield* store.list({ view: "archived" }), []);
      const finished = yield* store.apply({ action: "update", id, status: "Done" });
      yield* archive(finished.item.updatedAt);
      yield* store.apply({ action: "remove", id });
      assert.deepEqual(yield* store.list({ view: "archived" }), []);
      const removed = (yield* store.list({ view: "removed" }))[0];
      assert.match((yield* Effect.flip(archive(removed.updatedAt))).message, /Restore/);
    }).pipe(Effect.provide(Store.layer(":memory:"))),
  );
});
