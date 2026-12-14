import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import { ReplyConflict, storeOperation } from "./store-errors.ts";
import { revision } from "./revision.ts";
import type { DatabaseSync } from "node:sqlite";
import { type Item, replyInput } from "./model.ts";
import { saveProgress } from "./progress.ts";
import { createHash } from "node:crypto";

export type QueueResult = "queued" | "warning" | "unavailable" | "unknown";
export type Queue = (threadId: string, message: string) => Effect.Effect<QueueResult>;
type Transaction = <T>(fn: () => T) => T;

export function initReplies(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS codex_replies(
    requestId TEXT PRIMARY KEY, itemId TEXT NOT NULL REFERENCES items(id), revision TEXT NOT NULL,
    fingerprint TEXT NOT NULL, result TEXT NOT NULL, createdAt TEXT NOT NULL,
    UNIQUE(itemId,revision)
  )`);
}

// Reserve the displayed revision before launching the CLI. Never hold the write
// lock while Codex runs, and never retry an uncertain delivery automatically.
export const dispatchReply = Effect.fn("dispatchReply")(function* (
  db: DatabaseSync,
  load: (id: string) => Item,
  transaction: Transaction,
  raw: unknown,
  queue: Queue,
) {
  const input = yield* storeOperation(() => replyInput.parse(raw));
  const { requestId, id, thread, message, expectedUpdatedAt } = input;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([id, thread, message, expectedUpdatedAt]))
    .digest("hex");
  const started = yield* Clock.currentTimeMillis;
  const existing = yield* storeOperation(() =>
    transaction(() => {
      const prior = db
        .prepare("SELECT fingerprint,result FROM codex_replies WHERE requestId=?")
        .get(requestId);
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          throw new ReplyConflict({ message: "This reply changed. Review it again." });
        return String(prior.result);
      }
      const item = load(id);
      if (
        item.removedAt ||
        item.status === "Done" ||
        item.updatedAt !== expectedUpdatedAt ||
        !item.threads.includes(thread)
      ) {
        throw new ReplyConflict({
          message: "This task or its links changed. Reopen the task and check the destination.",
        });
      }
      if (
        db
          .prepare("SELECT 1 FROM codex_replies WHERE itemId=? AND revision=?")
          .get(id, expectedUpdatedAt)
      ) {
        throw new ReplyConflict({
          message:
            "A reply was already attempted for this update. Check the Codex thread before sending again.",
        });
      }
      db.prepare("INSERT INTO codex_replies VALUES(?,?,?,?,?,?)").run(
        requestId,
        id,
        expectedUpdatedAt,
        fingerprint,
        "pending",
        revision(started),
      );
      return undefined;
    }),
  );
  if (existing) return { result: existing };
  const result = yield* queue(thread.slice("codex://threads/".length), message);
  const time = yield* Clock.currentTimeMillis;
  yield* storeOperation(() =>
    transaction(() => {
      if (result === "unavailable") {
        db.prepare("DELETE FROM codex_replies WHERE requestId=?").run(requestId);
        return;
      }
      db.prepare("UPDATE codex_replies SET result=? WHERE requestId=?").run(result, requestId);
      const item = load(id);
      if (item.updatedAt !== expectedUpdatedAt || item.removedAt) return;
      if (result !== "unknown" && ["Needs input", "Review", "Waiting"].includes(item.status)) {
        const saved = saveProgress(
          db,
          load,
          {
            task_id: id,
            status: "waiting",
            now: "Reply queued",
            expectedUpdatedAt,
            note:
              result === "warning"
                ? "Open the Codex thread to check whether it resumed."
                : "Waiting for the next update from Codex.",
          },
          time,
          "queued-reply",
        );
        if (saved.changed) return;
      }
      // A new send requires the latest displayed revision, even if the outcome is uncertain.
      db.prepare("UPDATE items SET updatedAt=? WHERE id=?").run(revision(time, item.updatedAt), id);
    }),
  );
  return { result };
});
