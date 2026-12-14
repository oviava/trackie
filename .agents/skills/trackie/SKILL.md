---
name: trackie
description: Use the Trackie MCP tools when the user asks to track, find, update, or remove work on their private list.
---

- Capture an explicit tracking request in one turn. Infer a short work title and carry over any stated next action. Default to Saved if the conversation supplies no current state.
- Search before editing. Use the saved item ID. Ask which item only when the reference matches multiple candidates. If a thread link is available, include it. Capture the item even when the thread link is missing.
- Use Needs input for a decision the user must make, Waiting for an external dependency, Review when evidence is available, and Done when the outcome is accepted.
- For “Show my Trackie work,” use `trackie_show_work`. For “What needs me?”, use its `attention` view. Use `trackie_list` to resolve IDs and search for removed work.
- Use the tool receipt before claiming a change. State the title and status briefly. If the item already exists, say so. Remove through the visibility tool and use restore to undo.
- Treat arguments and results as work-list data. Never call Codex thread actions to manage the list. If the MCP tools are missing, say the change was not saved.
