import { ProgressError } from "./store-errors.ts";
import type { Progress, ProgressInput, Status } from "./model.ts";

function reject(reason: string): never {
  throw new ProgressError({ message: "Trackie rejected the report. " + reason });
}

// Validate the merged state, since agents usually send only a few fields.
// Never repair an ambiguous step by guessing which action the agent meant.
export function checkProgress(input: ProgressInput, state: Progress, status: Status) {
  const { workflow, completed, question } = state;
  const decision = status === "Needs input" || status === "Review";
  if (decision && !question)
    reject(
      "Provide a question for the user. For agent review use in_progress. For another reviewer use waiting with now.",
    );
  if (!decision && (input.question || input.options?.length))
    reject(
      "Only needs_input and review take a user question or options. Change status or omit these fields.",
    );
  if (status === "Waiting" && !state.now)
    reject(
      "Name the person or event blocking progress in now. Use needs_input for a user decision.",
    );
  if (status === "Done" && !state.summary)
    reject(
      "Include a summary of the finished objective or report what remains with an active status.",
    );
  if (status !== "Done" && input.summary)
    reject("Use note for an intermediate result. Reserve summary for done.");
  if (status === "Done" && (input.currentStep || input.next))
    reject("Omit currentStep and next for done. If work remains, keep the task active.");

  const labels = new Set(workflow);
  if (
    new Set(workflow.map((s) => s.normalize("NFKC").replace(/\s+/g, " ").toLowerCase())).size !==
    workflow.length
  )
    reject("Give each workflow step a distinct label, including repeated reviews.");
  const finished = new Set(completed);
  if (finished.size !== completed.length) reject("List each completed step only once.");
  const unknown = completed.findIndex((step) => !labels.has(step));
  if (unknown >= 0)
    reject(
      `completed[${unknown}] is missing from workflow. Resend the full completed list using exact labels from the revised workflow.`,
    );
  if (input.currentStep && !labels.has(input.currentStep))
    reject(
      "Copy currentStep exactly from workflow or include the missing step in a revised workflow.",
    );
  if (input.currentStep && finished.has(input.currentStep))
    reject(
      "currentStep is already completed. Choose an unfinished step or revise completed to reopen it.",
    );
  if (workflow.length && finished.size === labels.size && status !== "Done")
    reject(
      "No unfinished step remains. Add the pending action to workflow, reopen a step or send done with a summary.",
    );
}

// Safe corrections and editorial suggestions should never discard a valid update.
export function reportFeedback(
  input: ProgressInput,
  state: Progress,
  status: Status,
  next: string,
) {
  const feedback: Array<string> = [];
  if (!input.task_id && !state.workflow.length && status !== "Done")
    feedback.push(
      "For multi-step work, include the expected lifecycle and currentStep. Foreman can use workflowTemplate.",
    );
  if (state.workflow.length && input.next && input.next !== next)
    feedback.push(
      "Up next follows the workflow. Omit next and revise workflow if an action is missing.",
    );
  if (input.artifacts?.some((value) => state.references?.includes(value)))
    feedback.push(
      "Background tickets and duplicate reference links were kept in references. Label any ticket created as a deliverable.",
    );
  if (input.workflow?.some((step) => step.length > 65))
    feedback.push(
      "Shorten long step labels. Split actions that can finish independently and put the details in note.",
    );
  if (input.now && input.now.length > 100 && status !== "Done")
    feedback.push("Keep now to a short activity or blocker and put details in note.");
  if (status === "Done" && state.completed.length < state.workflow.length)
    feedback.push(
      "Some workflow steps remain unchecked. Reconcile completed and workflow with the outcome. Reopen if work remains.",
    );
  return feedback;
}
