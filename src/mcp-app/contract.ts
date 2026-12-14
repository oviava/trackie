import { z } from "zod";
import { itemSchema, fields, listInput } from "../model.ts";

export const workListUri = "ui://trackie/work-list.html";
export const changeStatusTool = "trackie_set_status";
const workView = z.enum(["active", "attention", "all"]);
export const showWorkInput = listInput.extend({ view: workView.optional() });

export function needsAttention(status: z.infer<typeof fields>["status"]) {
  return status === "Needs input" || status === "Review";
}
export const changeStatusInput = fields.pick({ status: true }).extend({
  id: z.uuid(),
  expectedUpdatedAt: z.iso.datetime(),
});

const workRow = itemSchema.extend({ removedAt: itemSchema.shape.removedAt.default(null) });

export const workList = z.object({
  items: z.array(workRow),
  view: workView,
});

export const statusReceipt = z.object({
  changed: z.boolean(),
  item: workRow,
});

export type WorkRow = z.infer<typeof workRow>;
