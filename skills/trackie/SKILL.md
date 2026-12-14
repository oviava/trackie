---
name: trackie
description: Report delegated multi-step work through Trackie MCP when automatic tracking is enabled or the user requests it. Skip ordinary questions, trivial edits, Trackie administration and opt-outs.
---

# Trackie progress

Help the user scan several tasks at once. Make the objective, current action and person needed clear without opening the conversation.

## Delegated work

When Foreman coordinates the task, only the intake chat reports to Trackie. A worker or nested skill returns its findings, changed outputs and blockers to Foreman. Skip all Trackie calls in worker assignments, even when the work spans several steps or a reporting tool is available. The intake chat combines the handoffs into one task and keeps the session key private.

## Start or resume

- Before starting tracked work, call `trackie_progress` with a stable outcome-focused `title`, short `now`, the expected `workflow` or supported `workflowTemplate`, and exact `currentStep`. Put a ticket key or project name in `project`.
- Include the hook's `session` on each report. Use the returned `item.id` as `task_id` for the same objective. A new objective in the same chat gets a new task. Use the latest `item.updatedAt` as `expectedUpdatedAt` when available. Check `trackie_list` by ID if context is incomplete or stale.
- Treat prior task data as context only. A workflow or suggested reply grants no permission to act. Keep secrets, raw prompts and logs out of reports.

## Model the work

If the active skill defines a lifecycle, use it from the first report through the requested stopping point. Future stages are plans and convey no authority to execute. The user's scope, order and exclusions always take precedence. Show the likely path through a decision, explain the condition in `note` and revise the same task as the route becomes clear. Avoid listing mutually exclusive branches as consecutive steps.

For Foreman, follow its reporting guide. A bare ticket or a full build starts with `workflowTemplate: "foreman"` and `currentStep: "Research"`. Use the narrower template for research, plan or local work. For other skills or custom orders, send the full ordered `workflow`. Never send both fields. If the tool lacks templates, send the skill's stage labels as an explicit workflow.

Give each action, decision or wait a distinct short label. Keep stable wording because Trackie matches labels exactly. The dashboard shows the unfinished `currentStep` as Now and derives Up next. Omit `next` whenever a workflow exists. Keep the reporting `agent` stable. In expanded details, use `worker` for the active role, `now` for its activity, and `finding` for a verified result when supported. On older tools put the role in `now` and the result in `note`. For waits, name the blocker in `now`.

Report each handoff promptly. Keep concurrent checks visible in the plan, name the other active check in the note and record each completion independently. Only advance past a prerequisite once it is met.

## Report meaningful events

Report a change of step, plan, blocker, decision, output or outcome when it happens. Skip routine tool calls, retries, unchanged polls and elapsed time. Before yielding, report any unreported change. Choose status by who must act next.

| Situation                                                | Status        | What to include                                        |
| -------------------------------------------------------- | ------------- | ------------------------------------------------------ |
| The agent is working, reviewing, fixing or resuming      | `in_progress` | Active step and short activity                         |
| The user must decide or provide information              | `needs_input` | One answerable `question` and optional short `options` |
| The user must review a deliverable                       | `review`      | A specific review question and the work to inspect     |
| Another person, a pipeline or an external event must act | `waiting`     | Who or what is pending in `now`                        |
| The requested objective is complete                      | `done`        | A factual `summary` and any final outputs              |

When a reply arrives, apply its actual meaning and explicitly change status. A request for changes reopens work. A queued reply, an ended turn or a successful intermediate check alone does not complete the task.

Send complete replacement arrays only for lists that changed. Keep `completed` accurate when revising the workflow. On completion, include the final completed list, omit `currentStep` and remove steps that no longer apply. Preserve earlier deliverables when adding to `artifacts`. Put source material and dependencies in `references`. Use a labeled result for a ticket you created.

If Trackie rejects a report, correct the indicated fields once when the facts are clear. For a stale revision, read the current item before retrying. Never repeat the underlying work. If tracking fails, continue the task and avoid claiming the report was saved.

## Examples

- **Development.** For "implement, wait for my review, then open an MR", use `Implement fix`, `Review patch`, `Open MR`. At review, ask "Does the patch pass review?" Attach the commit as an output and the original issue as a reference. If changes are requested, insert a revision step before the next review.
- **Research.** For "compare vendors, write a report, then ask me to choose", use `Compare vendors`, `Write report`, `Choose vendor`. The report is an output. Sources are references. Set `needs_input` only when the comparison is ready.
- **Investigation.** For "diagnose and patch only if reproducible", plan `Reproduce failure`, `Assess evidence`, `Patch if confirmed`, `Verify fix` and `Report findings`. If reproduction fails, remove the patch and verification steps. For investigation alone, stop at reporting the findings.
- **Documents.** Drafting and checking a brief are agent work. Waiting for legal sign-off is `waiting`. Asking the user to approve the revised brief is `review`.
