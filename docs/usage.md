# Using Trackie

Start work in Codex. With [automatic tracking](tracking.md) enabled, Codex reports progress on tasks with multiple steps. **My work** refreshes about every 2.5 seconds. It shows tasks Codex has reported and does not import your chat history.

Open **Needs you** to find tasks awaiting input or review. Expand a row to see its workflow, history, outputs and thread links. Search by task name or filter by agent.

Done opens below unfinished work. Choose Archive on a Done row to hide it from My work. Use Undo or open Archived in the toolbar and choose Unarchive to bring it back. Trackie keeps the thread links, history and summary. If work resumes, the task returns to My work automatically.

## Local storage and ports

Trackie stores your work in `data/trackie.sqlite`. Keep the checkout private and leave it in place after installing the app. The MCP server uses the checkout's scripts and dependencies.

To move the database, set `TRACKIE_DB` to the same absolute path when starting the dashboard, building the Mac app and installing the hooks. Set it in the [MCP configuration](../codex.example.toml) too. Rebuild the app if the path changes.

The browser dashboard uses `127.0.0.1:4317`. The desktop server tries the same port first and picks a free port if necessary. The widget's **Reply in Trackie** link always opens port 4317. Start the browser dashboard first if you use both.

## Codex

Ask "Show my Trackie work" for active tasks or "What needs me in Trackie?" for Needs input and Review. Compatible hosts show an inline list with a status selector and Undo. Text-only clients receive the same work as a list. The local MCP server runs on your Mac. This setup does not connect cloud Dot.

Codex marks a task Done when it reports completion. Ending a turn alone leaves the status unchanged.

## Manual entries

The **+** button saves a local task with a title, status and optional next action or thread link. The default status is **Saved**. Saving an entry does not send anything to Codex or start a new thread.

If the title or thread link already belongs to a task, Trackie returns the existing entry. Use **Manage links** to attach another thread. Open **Removed** with the trash icon to restore a removed task.

## Reply to Codex

Expand a task in the browser. Needs input and Review open the composer automatically for a linked local Codex thread. On other unfinished tasks, use **Message Codex**. The inline work list offers **Reply in Trackie** to open the same task in the local dashboard. If a link is missing, use **Link thread** and paste a local `codex://threads/<UUID>` link. Cloud task URLs can still be opened but cannot receive queued replies.

If several local threads are linked, select the destination and check it with **View selected thread**. A suggested reply only fills the draft. Edit the text and click **Send to Codex** when ready. The browser sends the displayed text to the local server. It runs [codex queue](https://learn.chatgpt.com/docs/developer-commands?surface=cli#cli-codex-queue) with the selected UUID and `--resume`. A message can start work in the linked session. Never include secrets. The message is passed as a literal CLI argument and becomes part of the Codex conversation.

A queue receipt confirms that Codex accepted the message. Trackie moves a pending decision to Waiting until another report arrives. If Codex can't resume, open the destination thread to check the queue. Check that thread before retrying an uncertain delivery. The dashboard rejects changed tasks and unlinked destinations. Trackie stores a fingerprint and delivery metadata for duplicate detection. No MCP tool can send replies through this feature.

For decision prompts, agents can pass `status: "needs_input"`, a `question`, and up to six short `options` to `trackie_progress`. These choices are suggestions without automatic actions. Set `TRACKIE_CODEX_BIN` before starting the dashboard to override the local CLI path.
