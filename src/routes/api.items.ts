import { queueCodex } from "../codex-queue.server.ts";
import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import { createFileRoute } from "@tanstack/react-router";
import { Store } from "../store.ts";

function handle(request: Request, write: boolean) {
  const url = new URL(request.url);
  const test =
    process.env.TRACKIE_TEST_DB && process.env.TRACKIE_DB === process.env.TRACKIE_TEST_DB;
  const port = process.env.TRACKIE_DESKTOP_PORT ?? (test ? "14317" : "4317");
  if (url.origin !== "http://127.0.0.1:" + port) return new Response(null, { status: 403 });
  if (
    request.headers.get("sec-fetch-site") &&
    !["same-origin", "none"].includes(request.headers.get("sec-fetch-site")!)
  )
    return new Response(null, { status: 403 });
  if (
    write &&
    (request.headers.get("origin") !== url.origin ||
      request.headers.get("content-type") !== "application/json")
  )
    return new Response(null, { status: 403 });
  return Effect.runPromise(
    execute(request, url, write).pipe(
      Effect.provide(Store.layer()),
      Effect.catchTag("ReplyConflict", (error) => Effect.succeed(failure(error.message, 409))),
      Effect.catchTag("WorkItemError", (error) => Effect.succeed(failure(error.message))),
      Effect.catch(() =>
        Effect.succeed(
          failure("Could not process that request. Check the title, status, and Codex link."),
        ),
      ),
    ),
  );
}

const headers = { "Cache-Control": "no-store" };
function failure(error: string, status = 400) {
  return Response.json({ error }, { status, headers });
}

const execute = Effect.fn("items")(function* (request: Request, url: URL, write: boolean) {
  const db = yield* Store;
  if (!write) {
    const items = yield* db.list(Object.fromEntries(url.searchParams));
    return Response.json(items, { headers });
  }
  const input: unknown = yield* Effect.tryPromise(() => request.json());
  if (Predicate.hasProperty(input, "action") && input.action === "sendToCodex") {
    if (request.headers.get("x-trackie-action") !== "explicit-reply")
      return new Response(null, { status: 403 });
    return Response.json(yield* db.sendToCodex(input, queueCodex), { headers });
  }
  return Response.json(yield* db.apply(input), { headers });
});

export const Route = createFileRoute("/api/items")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request, false),
      POST: ({ request }) => handle(request, true),
    },
  },
});
