// Shared by the installer, hook reminders and the MCP server.
export const scope =
  "Track delegated work with multiple meaningful steps. Skip ordinary questions, trivial edits, Trackie administration and opt-outs such as [no trackie]. In a Foreman run only the intake chat reports. Workers skip Trackie.";
export const milestones =
  "Report changes in step, plan, blocker, decision, deliverable or outcome. Skip unchanged activity.";
export const workflowRule =
  "Start with title, now, currentStep and the full expected workflow through the requested stopping point. Use a skill’s defined lifecycle when available. Foreman uses workflowTemplate instead of workflow when supported. Omit next. Revise the same task after classification or a change of plan.";
export const statusRule =
  "Use in_progress for agent work including self-review, needs_input for a user decision, review for the user's review, waiting for another person or event, and done only for a completed objective.";
