import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Schema from "effect/Schema";
import { storeOperation, WorkItemError } from "./store-errors.ts";
import { revision } from "./revision.ts";
import { nextFor } from "./workflow.ts";
import { dispatchReply, initReplies, type Queue, type QueueResult } from "./replies.ts";
import { initProgress, readProgress, saveProgress, titleKey } from "./progress.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { listInput, mutation, statuses, type Item, type Receipt } from "./model.ts";

const Row = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  titleKey: Schema.String,
  status: Schema.Literals(statuses),
  nextAction: Schema.String,
  updatedAt: Schema.String,
  archivedAt: Schema.NullOr(Schema.String),
  removedAt: Schema.NullOr(Schema.String),
});
const decodeRow = Schema.decodeUnknownSync(Schema.UndefinedOr(Row));
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));

export function acquireDatabase(path: string) {
  return Effect.acquireRelease(
    storeOperation(() => {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      return new DatabaseSync(path);
    }),
    (db) => Effect.sync(() => db.close()),
  );
}

export class Store extends Context.Service<Store, ReturnType<typeof makeStore>>()("trackie/Store") {
  static layer(path = process.env.TRACKIE_DB ?? resolve("data/trackie.sqlite")) {
    return Layer.effect(
      Store,
      Effect.gen(function* () {
        const db = yield* acquireDatabase(path);
        yield* storeOperation(() => {
          db.exec("PRAGMA busy_timeout = 5000");
          initializeStore(db);
        });
        return makeStore(db);
      }),
    );
  }
}

function makeStore(db: DatabaseSync) {
  function hydrate(row: typeof Row.Type): Item {
    const { titleKey: _key, ...item } = row;
    const threads = db
      .prepare("SELECT url FROM threads WHERE itemId = ? ORDER BY rowid")
      .all(row.id);
    const detail = readProgress(db, row.id);
    return {
      ...item,
      ...detail,
      nextAction: nextFor(detail.progress, item.status, item.nextAction),
      threads: threads.map(({ url }) => String(url)),
    };
  }
  function itemById(id: string) {
    const row = decodeRow(db.prepare("SELECT * FROM work_items WHERE id = ?").get(id));
    if (!row) throw new WorkItemError({ message: "Work item not found." });
    return hydrate(row);
  }
  function byThread(url: string) {
    return decodeRow(
      db
        .prepare(
          "SELECT work_items.* FROM work_items JOIN threads ON work_items.id = threads.itemId WHERE threads.url = ?",
        )
        .get(url),
    );
  }
  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      if (
        error instanceof Error &&
        error.message.includes("UNIQUE constraint failed: items.titleKey")
      )
        throw new WorkItemError({
          message: "An active item already uses that title.",
          cause: error,
        });
      throw error;
    }
  }
  function apply(raw: unknown, time: number): Receipt {
    const input = mutation.parse(raw);
    return transaction(() => {
      let receipt: Receipt;
      if (input.action === "add") {
        const linked = input.thread && byThread(input.thread);
        const existing =
          linked ||
          decodeRow(
            db
              .prepare("SELECT * FROM work_items WHERE titleKey = ? AND removedAt IS NULL")
              .get(titleKey(input.title)),
          );
        if (existing) {
          receipt = { action: "existing", changed: false, item: hydrate(existing) };
        } else {
          const id = randomUUID();
          db.prepare("INSERT INTO items VALUES (?, ?, ?, ?, ?, ?, NULL)").run(
            id,
            input.title,
            titleKey(input.title),
            input.status ?? "Saved",
            input.nextAction ?? "",
            revision(time),
          );
          if (input.thread) db.prepare("INSERT INTO threads VALUES (?, ?)").run(input.thread, id);
          receipt = { action: "add", changed: true, item: itemById(id) };
        }
      } else {
        const item = itemById(input.id);
        if (item.removedAt && !["restore", "remove"].includes(input.action))
          throw new WorkItemError({ message: "Restore this item before editing it." });
        if (
          "expectedUpdatedAt" in input &&
          input.expectedUpdatedAt &&
          input.expectedUpdatedAt !== item.updatedAt
        )
          throw new WorkItemError({
            message: "Work item changed since this list loaded. Open My work again.",
          });
        const now = revision(time, item.updatedAt);
        let changed = false;
        switch (input.action) {
          case "update": {
            const { title = item.title, status = item.status } = input;
            if (
              item.progress?.workflow.length &&
              input.nextAction !== undefined &&
              input.nextAction !== item.nextAction
            )
              throw new WorkItemError({
                message:
                  "Work item uses a workflow. Update its steps with trackie_progress to change Up next.",
              });
            const nextAction = nextFor(item.progress, status, input.nextAction ?? item.nextAction);
            changed =
              title !== item.title || status !== item.status || nextAction !== item.nextAction;
            if (changed)
              db.prepare(
                "UPDATE items SET title=?,titleKey=?,status=?,nextAction=?,updatedAt=? WHERE id=?",
              ).run(title, titleKey(title), status, nextAction, now, item.id);
            break;
          }
          case "link": {
            const linked = byThread(input.thread);
            if (linked && linked.id !== item.id)
              throw new WorkItemError({
                message: "That thread is already linked to another item.",
              });
            changed = !linked;
            if (changed) db.prepare("INSERT INTO threads VALUES (?, ?)").run(input.thread, item.id);
            break;
          }
          case "unlink":
            changed = !!db
              .prepare("DELETE FROM threads WHERE url=? AND itemId=?")
              .run(input.thread, item.id).changes;
            break;
          case "archive":
          case "unarchive": {
            if (item.status !== "Done")
              throw new WorkItemError({ message: "Only Done tasks can be archived." });
            changed = input.action === "archive" ? !item.archivedAt : !!item.archivedAt;
            if (changed) {
              if (input.action === "archive")
                db.prepare("INSERT INTO archives(itemId, archivedAt) VALUES (?, ?)").run(
                  item.id,
                  now,
                );
              else db.prepare("DELETE FROM archives WHERE itemId=?").run(item.id);
            }
            break;
          }
          case "remove":
          case "restore": {
            const removedAt = input.action === "remove" ? (item.removedAt ?? now) : null;
            changed = removedAt !== item.removedAt;
            if (changed)
              db.prepare("UPDATE items SET removedAt=?,updatedAt=? WHERE id=?").run(
                removedAt,
                now,
                item.id,
              );
            break;
          }
        }
        if (changed && ["link", "unlink", "archive", "unarchive"].includes(input.action))
          db.prepare("UPDATE items SET updatedAt=? WHERE id=?").run(now, item.id);
        receipt = { action: input.action, changed, item: itemById(item.id) };
      }
      return receipt;
    });
  }
  function list(raw: unknown = {}): Array<Item> {
    const { view = "active", query = "" } = listInput.parse(raw);
    const condition = {
      removed: "removedAt IS NOT NULL",
      archived: "archivedAt IS NOT NULL",
      all: "removedAt IS NULL AND archivedAt IS NULL",
      active: "removedAt IS NULL AND status != 'Done'",
    }[view];
    const rows = decodeRows(db.prepare("SELECT * FROM work_items WHERE " + condition).all());
    const search = titleKey(query);
    return rows
      .map(hydrate)
      .filter((item) =>
        [
          item.title,
          item.nextAction,
          item.progress?.now ?? "",
          item.progress?.currentStep ?? "",
          item.progress?.project ?? "",
          item.progress?.worker ?? "",
          item.progress?.finding ?? "",
          item.id,
          ...item.threads,
        ].some((value) => titleKey(value).includes(search)),
      )
      .sort((a, b) =>
        view === "removed"
          ? (b.removedAt ?? "").localeCompare(a.removedAt ?? "")
          : statuses.indexOf(a.status) - statuses.indexOf(b.status) ||
            b.updatedAt.localeCompare(a.updatedAt),
      );
  }
  return {
    apply: Effect.fn("Store.apply")(function* (raw: unknown) {
      const time = yield* Clock.currentTimeMillis;
      return yield* storeOperation(() => apply(raw, time));
    }),
    list: (raw?: unknown) => storeOperation(() => list(raw)),
    sendToCodex: (input: unknown, queue: Queue) =>
      dispatchReply(db, itemById, transaction, input, queue),
    progress: Effect.fn("Store.progress")(function* (raw: unknown) {
      const time = yield* Clock.currentTimeMillis;
      return yield* storeOperation(() => transaction(() => saveProgress(db, itemById, raw, time)));
    }),
  };
}

export function initializeStore(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, titleKey TEXT NOT NULL,
      status TEXT NOT NULL, nextAction TEXT NOT NULL, updatedAt TEXT NOT NULL, removedAt TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_title ON items(titleKey) WHERE removedAt IS NULL;
    CREATE TABLE IF NOT EXISTS archives (
      itemId TEXT PRIMARY KEY REFERENCES items(id), archivedAt TEXT NOT NULL
    );
    CREATE VIEW IF NOT EXISTS work_items AS
      SELECT items.*, archives.archivedAt FROM items LEFT JOIN archives ON items.id = archives.itemId;
    CREATE TRIGGER IF NOT EXISTS clear_archive AFTER UPDATE OF status, removedAt ON items
      WHEN NEW.status != 'Done' OR NEW.removedAt IS NOT NULL
      BEGIN DELETE FROM archives WHERE itemId = NEW.id; END;
    CREATE TABLE IF NOT EXISTS threads (url TEXT PRIMARY KEY, itemId TEXT NOT NULL REFERENCES items(id));
  `);
  initProgress(db);
  initReplies(db);
}

// Synchronous adapter for local tools that own a store for several operations.
export function openStore(path?: string) {
  const runtime = ManagedRuntime.make(Store.layer(path));
  return {
    apply: (raw: unknown) => runtime.runSync(Store.use((store) => store.apply(raw))),
    list: (raw?: unknown) => runtime.runSync(Store.use((store) => store.list(raw))),
    progress: (raw: unknown) => runtime.runSync(Store.use((store) => store.progress(raw))),
    sendToCodex: (raw: unknown, queue: (thread: string, message: string) => Promise<QueueResult>) =>
      runtime.runPromise(
        Store.use((store) =>
          store.sendToCodex(raw, (thread, message) => Effect.promise(() => queue(thread, message))),
        ),
      ),
    close: () => Effect.runSync(runtime.disposeEffect),
  };
}
