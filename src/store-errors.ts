import * as Data from "effect/Data";
import * as Effect from "effect/Effect";

// Only these domain errors have messages that are safe to return to a client.
export class WorkItemError extends Data.TaggedError("WorkItemError")<{
  message: string;
  cause?: unknown;
}> {}
export class ProgressError extends Data.TaggedError("ProgressError")<{ message: string }> {}
export class ReplyConflict extends Data.TaggedError("ReplyConflict")<{ message: string }> {}
export class StoreError extends Data.TaggedError("StoreError")<{ cause: unknown }> {}

export function storeOperation<A>(operation: () => A) {
  return Effect.try({
    try: operation,
    catch: (cause) =>
      cause instanceof WorkItemError ||
      cause instanceof ProgressError ||
      cause instanceof ReplyConflict
        ? cause
        : new StoreError({ cause }),
  });
}
