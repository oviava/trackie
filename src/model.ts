import * as Struct from "effect/Struct";
import { z } from "zod";
import { workflowTemplates } from "./workflow.ts";
import { statusRule } from "./reporting.ts";

export const statuses = [
  "Needs input",
  "Review",
  "In progress",
  "Waiting",
  "Saved",
  "Done",
] as const;
export const status = z.enum(statuses);
export const title = z.string().trim().min(1).max(160);
export const nextAction = z.string().trim().max(500);
export const threadLink = z
  .string()
  .trim()
  .max(2048)
  .transform((raw, ctx) => {
    try {
      const url = new URL(raw);
      if (
        url.protocol === "codex:" &&
        url.hostname === "threads" &&
        /^\/[a-z0-9_-]+\/?$/i.test(url.pathname)
      ) {
        return "codex://threads/" + url.pathname.split("/")[1];
      }
      if (
        url.protocol === "https:" &&
        url.host === "chatgpt.com" &&
        /^\/codex\/tasks\/[a-z0-9_-]+\/?$/i.test(url.pathname)
      ) {
        return url.origin + url.pathname.replace(/\/$/, "");
      }
    } catch {}
    ctx.addIssue({
      code: "custom",
      message: "Use a local Codex thread link or a ChatGPT Codex task URL.",
    });
    return z.NEVER;
  });
export const localThread = z
  .string()
  .regex(/^codex:\/\/threads\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
export const replyInput = z.strictObject({
  action: z.literal("sendToCodex"),
  requestId: z.uuid(),
  id: z.uuid(),
  thread: localThread,
  message: z
    .string()
    .min(1)
    .max(4000)
    .refine((s) => !!s.trim() && !s.includes("\0")),
  expectedUpdatedAt: z.iso.datetime(),
});
export const fields = z.object({ title, status, nextAction });
export const addInput = fields
  .partial({ status: true, nextAction: true })
  .extend({ thread: threadLink.optional() });
export const listInput = z.object({
  query: z.string().trim().max(160).optional(),
  view: z.enum(["active", "all", "archived", "removed"]).optional(),
});
export const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), ...addInput.shape }),
  z.object({
    action: z.literal("update"),
    id: z.uuid(),
    ...fields.partial().shape,
    expectedUpdatedAt: z.iso.datetime().optional(),
  }),
  z.object({ action: z.enum(["link", "unlink"]), id: z.uuid(), thread: threadLink }),
  z.object({
    action: z.enum(["archive", "unarchive"]),
    id: z.uuid(),
    expectedUpdatedAt: z.iso.datetime(),
  }),
  z.object({ action: z.enum(["remove", "restore"]), id: z.uuid() }),
]);

export type Status = z.infer<typeof status>;
const steps = z.array(title).max(64);
const note = z.string().trim().max(1000);
export const progressState = z.object({
  agent: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .optional()
    .describe("Reporting agent name, such as Codex"),
  worker: z
    .string()
    .trim()
    .max(80)
    .optional()
    .describe(
      "Role doing the current work, such as Researcher or Implementers. Clear with an empty string.",
    ),
  finding: note
    .optional()
    .describe("A verified finding for the current stage. Clear with an empty string."),
  project: z.string().trim().max(80).optional().describe("Short project or ticket name"),
  currentStep: title.optional().describe("Exact active stage shown in Now, such as Research."),
  now: nextAction.describe(
    "Activity in the expanded task. For waiting, name the person or event needed.",
  ),
  workflow: steps.describe(
    "Full expected lifecycle through the requested stopping point. Planned steps may change. Send the revised list when the route changes. Omit when using workflowTemplate.",
  ),
  completed: steps.describe("Full list of finished step labels, copied exactly from workflow."),
  note: note.describe(
    "Brief evidence, constraints or reason for a change. Clear stale notes with an empty string.",
  ),
  question: nextAction.describe(
    "One specific question for the user. Required for needs_input and review.",
  ),
  options: z
    .array(title)
    .max(6)
    .optional()
    .describe("Short suggested replies for a human decision. Each fills an editable draft."),
  summary: note.describe("Outcome of the completed objective. Required for done."),
  artifacts: z
    .array(nextAction.min(1))
    .max(32)
    .describe(
      "Outputs produced by this work, such as commits with short labels, created MRs or reports. Exclude source tickets and dependencies.",
    ),
  references: z
    .array(nextAction.min(1))
    .max(32)
    .optional()
    .describe("Source tickets, dependencies and other background links."),
});
export type Progress = z.infer<typeof progressState>;
export const progressInput = progressState.partial().extend({
  workflowTemplate: z
    .enum(Struct.keys(workflowTemplates))
    .optional()
    .describe(
      "Seed or replace a plan with one Foreman template. Use foreman for a bare ticket or build. Select the matching narrower route when requested. Omit on ordinary progress updates and when supplying a custom workflow.",
    ),
  title: title.optional().describe("Required for new work. Use a distinct, stable title."),
  task_id: z.uuid().optional().describe("Use the saved ID for all subsequent reports."),
  session: z
    .uuid()
    .optional()
    .describe("Copy the Trackie session key from the hook when available."),
  status: z
    .enum(["in_progress", "needs_input", "waiting", "review", "done"])
    .optional()
    .describe(statusRule),
  next: nextAction
    .optional()
    .describe(
      "Only for tasks without a workflow. Omit for workflows and revise workflow if a step is missing.",
    ),
  expectedUpdatedAt: z.iso.datetime().optional(),
});
export type ProgressInput = z.infer<typeof progressInput>;
export const report = z.object({
  at: z.string(),
  status,
  now: z.string(),
  next: z.string(),
  note: z.string(),
});
export type Report = z.infer<typeof report>;

// A completed report can use the full summary as its activity.
export const savedProgress = progressState.extend({ now: z.string() });
export const itemSchema = fields.extend({
  id: z.uuid(),
  threads: z.array(z.string()),
  progress: savedProgress.optional(),
  history: z.array(report).optional(),
  updatedAt: z.iso.datetime(),
  archivedAt: z.iso.datetime().nullable().optional(),
  removedAt: z.iso.datetime().nullable(),
});
export const receiptSchema = z.object({
  action: z.string(),
  changed: z.boolean(),
  item: itemSchema,
  feedback: z.array(z.string()).optional(),
});
export type Item = z.infer<typeof itemSchema>;
export type Receipt = z.infer<typeof receiptSchema>;
