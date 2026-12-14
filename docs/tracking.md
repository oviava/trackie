# Automatic tracking in Codex

[Connect Codex](../README.md#connect-codex) before enabling automatic progress reports. The installer updates your account's hooks, global instructions and Trackie skill. Preview the changes first.

```sh
npm run tracking -- preview codex
npm run tracking -- install codex
```

Open `codex` in Terminal and enter `/hooks`. Review the three commands that run `scripts/trackie-hook.ts` before trusting them. Start a fresh conversation. If the desktop client still lists the old tools, restart it. For custom storage, set the same absolute `TRACKIE_DB` path during installation and in the server configuration.

The installer adds the [Trackie skill](../skills/trackie/SKILL.md) under the Codex skills directory. The global instructions select tracked work. The skill explains when to report and how to model user decisions, external waits and conditional steps. Rerun the installer after changing the skill source. It preserves locally edited skills, unrelated hook groups and global instructions, and saves private backups before updates. To remove the unmodified managed skill, hooks and managed instructions, run `npm run tracking -- remove codex`. Removal leaves the MCP connection and saved work in place.

## When progress appears

- The global instructions ask Codex to record delegated multi-step work. Conversation and simple requests should stay off the list. Start a request with `[no trackie]` to suppress hook reminders and tell the model to skip it. The prefix does not revoke MCP access.
- `UserPromptSubmit` supplies a session key and the last linked task, if any. Only continue that task when the objective still matches. A session can switch tasks. Each Codex link belongs to one item, so an existing link stays with its original item.
- `PostToolUse` recognizes successful Trackie receipts. It can remind the model after eight supported tool calls and five minutes without a report. Reminders are at least five minutes apart. A single silent command cannot trigger a timer.
- `Stop` can request one follow-up when an in-progress item has an edit or at least three supported tool calls since the last report in that turn. It never completes work automatically. If tracking is unavailable, the agent should keep working.

The hooks keep session identifiers, counters, timestamps and task associations in local SQLite. The handler checks for the opt-out prefix and never saves raw prompts or tool logs. It removes inactive session associations after 30 days on a later prompt. Task summaries, workflow steps, output references and reports remain in the private work list. The browser shows the last 12 reports. The MCP client receives progress data on reads. Keep sensitive content out of summaries. Reports are agent statements, not independent verification.

## Report a milestone

Report changes in the work, including a new blocker, a decision, a handoff, a new output and the final outcome. Tool counts and elapsed time trigger fallback reminders only.

| Who needs to act                   | Status        | What to send                               |
| ---------------------------------- | ------------- | ------------------------------------------ |
| Agent, including self-review       | `in_progress` | Current action                             |
| User making a decision             | `needs_input` | A specific question                        |
| User reviewing work                | `review`      | A review question and the deliverable      |
| Another person or external service | `waiting`     | What is blocking the task in `now`         |
| Objective complete                 | `done`        | Final summary and accurate completed steps |

Start with `title`, `now`, `currentStep` and the full expected workflow through the requested stopping point. A skill can supply its ordered `workflow` or choose a reusable `workflowTemplate`. A bare Foreman ticket uses `foreman`. The alternatives are `foreman-local`, `foreman-plan`, `foreman-research`, `foreman-answer` and `foreman-duplicate`. Templates only populate editable steps. They grant no authority to act. Send a template only at intake or on a route change. Preserve the item ID and reconcile completed labels on a change.

The overview shows the stage and next pending step. Expand a task for the active `worker`, current activity in `now`, verified `finding` and all planned steps. The worker and finding clear on stage or status changes unless supplied again. Waiting tasks show the blocker in `now`.

Use short, distinct actions. Give approvals, opening merge requests, checks and merging separate steps if the work calls for them. Trackie takes **Up next** from the first unfinished step after `currentStep`. If an action is missing, revise the workflow. Use free-form `next` for tasks without a workflow.

Put deliverables created by this work in `artifacts` and supporting links in `references`. Trackie treats bare Jira issue URLs as references, including on earlier tasks. Use a labeled result for a ticket created as a deliverable.

Include the hook's `session` key when supplied. For each later call, pass the saved `item.id` as `task_id`. Send `expectedUpdatedAt` with the last known revision to reject a stale write. Send the entire updated list when changing `workflow`, `completed`, `artifacts` or `references`. Include `project` for the label under the title, `agent` for the reporting client and `currentStep` to highlight a specific step by name. With no explicit current step, Trackie highlights the first unfinished step. Other fields include `note`, `question` and `summary`. Use `in_progress`, `needs_input`, `review`, `waiting` or `done` for `status`.

The server validates each progress report against the saved workflow. Unknown or duplicate labels, a completed current step, missing questions and unsupported status combinations return an error without changing the item. On an error, fix the indicated fields and retry the report once if the facts are clear. A successful response may include `feedback` about safely corrected links, a conflicting next action or lengthy text. Review those suggestions without repeating work. A status change clears the old note unless you send a new one.

Use `trackie_list` to resolve a duplicate title before updating by ID. A duplicate created without a matching session returns the saved row without changing it. The tracker cannot guarantee that a model will report every milestone.
