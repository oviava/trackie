import * as Effect from "effect/Effect";
import * as ManagedRuntime from "effect/ManagedRuntime";
import { overviewNow } from "../src/workflow.ts";
import { scope, milestones, workflowRule, statusRule } from "../src/reporting.ts";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { resolve } from "node:path";
import {
  addInput,
  progressInput,
  fields,
  listInput,
  threadLink,
  type Receipt,
} from "../src/model.ts";
import {
  changeStatusInput,
  changeStatusTool,
  needsAttention,
  showWorkInput,
  workListUri,
} from "../src/mcp-app/contract.ts";
import { Store } from "../src/store.ts";

const runtime = ManagedRuntime.make(
  Store.layer(process.env.TRACKIE_DB ?? resolve(import.meta.dirname, "../data/trackie.sqlite")),
);
const server = new McpServer(
  { name: "trackie", version: "0.1.0" },
  {
    instructions:
      "Private work list. When automatic tracking is enabled, use trackie_progress. " +
      scope +
      " Otherwise save explicit tracking requests. Ask only when multiple items could match. Find a stable ID before editing. Report a mutation only after a successful receipt. Remove is reversible using restore. Thread links are references only. Use trackie_show_work when the user asks to see their work; use its attention view for what needs them.",
  },
);
server.server.onclose = () => {
  void runtime.dispose();
};
const id = z.uuid();
const result = (text: string, data: object) => ({
  content: [{ type: "text" as const, text }],
  structuredContent: { ...data },
});
function apply(input: unknown, progress = false) {
  return runtime.runPromise(
    Store.use((db) => (progress ? db.progress(input) : db.apply(input))).pipe(
      Effect.match({
        onSuccess: (receipt: Receipt) => {
          const { item, action, changed } = receipt;
          const hint = receipt.feedback?.length ? " " + receipt.feedback.join(" ") : "";
          return result(
            `${action === "existing" && progress ? "Existing title, report not applied. Verify the match and retry with task_id or use a distinct title" : changed ? action : "No change"} · ${item.title} · ${item.status}${item.removedAt ? " · Removed" : item.archivedAt ? " · Archived" : ""} · ${item.id}${hint}`,
            receipt,
          );
        },
        onFailure: (error) => {
          const message =
            error._tag === "WorkItemError" || error._tag === "ProgressError"
              ? error.message
              : "Trackie could not save that change.";
          return { isError: true, content: [{ type: "text" as const, text: message }] };
        },
      }),
    ),
  );
}
server.registerTool(
  "trackie_progress",
  {
    description: [
      milestones,
      workflowRule,
      statusRule,
      "Reuse item.id as task_id only for the same objective and include the supplied session key. Send complete replacement arrays only for changed lists. Put deliverables in artifacts and source links in references. Correct rejected reports without repeating work. Never include secrets or transcripts.",
    ].join(" "),
    inputSchema: progressInput.shape,
    annotations: { openWorldHint: false, destructiveHint: false },
  },
  async (input) => apply(input, true),
);
server.registerTool(
  "trackie_list",
  {
    description:
      "Find or list Trackie items by title, project, ID, current step, worker, next action or thread URL. Choose archived for archived tasks or removed for items to restore.",
    inputSchema: listInput.shape,
  },
  async (input) => {
    const items = await runtime.runPromise(Store.use((db) => db.list(input)));
    return result(
      items.length
        ? items
            .map(({ status, title, progress, nextAction, id }) =>
              [status, title, overviewNow(progress, status), nextAction || "No next action", id]
                .filter(Boolean)
                .join(" · "),
            )
            .join("\n")
        : "No matching work.",
      { items },
    );
  },
);
server.registerTool(
  "trackie_add",
  {
    description:
      "Track a new item. Optional Codex link, status, and next action. Returns existing item when duplicate.",
    inputSchema: addInput.shape,
  },
  async (input) => apply({ action: "add", ...input }),
);
server.registerTool(
  "trackie_update",
  {
    description:
      "Manual changes by saved item ID. For agent milestones and workflow changes use trackie_progress.",
    inputSchema: { id, ...fields.partial().shape },
  },
  async (input) => apply({ action: "update", ...input }),
);
server.registerTool(
  "trackie_thread",
  {
    description: "Link or unlink a Codex thread reference for a saved work item.",
    inputSchema: { id, action: z.enum(["link", "unlink"]), thread: threadLink },
  },
  async (input) => apply(input),
);
server.registerTool(
  "trackie_visibility",
  {
    description: "Remove work from the list or restore it. Restore undoes removal.",
    inputSchema: { id, action: z.enum(["remove", "restore"]) },
  },
  async (input) => apply(input),
);
registerAppResource(
  server,
  "Trackie work list",
  workListUri,
  { mimeType: RESOURCE_MIME_TYPE },
  async () => {
    let text: string;
    try {
      text = await readFile(new URL("../dist/mcp/work-list.html", import.meta.url), "utf8");
    } catch {
      throw new Error("Trackie’s inline view is unavailable. Run npm run build:mcp in Trackie.");
    }
    return {
      contents: [
        { uri: workListUri, mimeType: RESOURCE_MIME_TYPE, text, _meta: { ui: { csp: {} } } },
      ],
    };
  },
);
registerAppTool(
  server,
  "trackie_show_work",
  {
    title: "Show Trackie work",
    description:
      "Open the interactive Trackie work list. Use attention for Needs input and Review, active for unfinished work, or all to include Done.",
    inputSchema: showWorkInput.shape,
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: workListUri, visibility: ["model"] } },
  },
  async ({ query, view = "active" }) => {
    const rows = await runtime.runPromise(
      Store.use((db) => db.list({ query, view: view === "all" ? "all" : "active" })),
    );
    const items = rows.filter((item) => view !== "attention" || needsAttention(item.status));
    return result(
      items.length
        ? items
            .map(({ status, title, nextAction, id, threads, progress }) =>
              [
                status,
                title,
                ...[overviewNow(progress, status)].filter(Boolean),
                nextAction || "No next action",
                id,
                ...threads,
              ].join(" · "),
            )
            .join("\n")
        : "No matching work.",
      { items, view },
    );
  },
);
registerAppTool(
  server,
  changeStatusTool,
  {
    description:
      "Change only the status of the selected Trackie item if its displayed revision still matches.",
    inputSchema: changeStatusInput.shape,
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (input) => apply({ action: "update", ...input }),
);
try {
  await runtime.context();
  await server.connect(new StdioServerTransport());
} catch (error) {
  await runtime.dispose();
  throw error;
}
