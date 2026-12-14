import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import type { Queue, QueueResult } from "./replies.ts";

const execute = promisify(execFile);

// The caller validates the linked UUID. Pass the message as one literal argument.
export const queueCodex: Queue = Effect.fn("queueCodex")(function* (
  threadId: string,
  message: string,
) {
  const testing =
    process.env.TRACKIE_TEST_DB && process.env.TRACKIE_TEST_DB === process.env.TRACKIE_DB;
  const command = testing
    ? process.env.TRACKIE_TEST_CLI
    : (process.env.TRACKIE_CODEX_BIN ??
      (existsSync("/opt/homebrew/bin/codex") ? "/opt/homebrew/bin/codex" : "codex"));
  if (!command) return "unavailable" as const;
  return yield* Effect.tryPromise({
    try: (signal) =>
      execute(command, ["queue", "--thread", threadId, "--message=" + message, "--resume"], {
        timeout: 15000,
        maxBuffer: 128 * 1024,
        shell: false,
        signal,
      }),
    catch: (cause) => cause,
  }).pipe(
    Effect.match({
      onFailure: (error): QueueResult => {
        const code = Predicate.hasProperty(error, "code") ? error.code : undefined;
        return code === "ENOENT" || code === "EACCES" ? "unavailable" : "unknown";
      },
      // The daemon may warn that it couldn't resume after accepting the message.
      onSuccess: ({ stderr, stdout }): QueueResult =>
        stderr.trim() || /warn|unable to resume|failed to resume/i.test(stdout)
          ? "warning"
          : "queued",
    }),
  );
});
