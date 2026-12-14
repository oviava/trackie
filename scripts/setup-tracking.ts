import { scope, milestones, workflowRule, statusRule } from "../src/reporting.ts";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  lstatSync,
  chmodSync,
  unlinkSync,
  readdirSync,
  rmdirSync,
  realpathSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";

type Handler = { type: string; command?: string; timeout?: number };
type Group = { matcher?: string; hooks: Array<Handler> };
type Config = { hooks?: Record<string, Array<Group>> };
const [mode, client] = process.argv.slice(2);
if (!["install", "remove", "preview"].includes(mode) || !["codex", "claude"].includes(client))
  throw new Error("Usage: node scripts/setup-tracking.ts preview|install|remove codex|claude");
const home =
  process.env.TRACKIE_SETTINGS_HOME ??
  (client === "codex" ? process.env.CODEX_HOME : process.env.CLAUDE_CONFIG_DIR) ??
  join(homedir(), "." + client);
const settings = join(home, client === "codex" ? "hooks.json" : "settings.json");
const instructions = join(home, client === "codex" ? "AGENTS.md" : "CLAUDE.md");
const start = "<!-- trackie-auto:start -->",
  end = "<!-- trackie-auto:end -->";
const guidance = `${start}
## Trackie progress

Automatic tracking is enabled. ${scope}
${client === "codex" ? "Use the trackie skill at " + join(home, "skills/trackie/SKILL.md") + " for tracked work." : [workflowRule, milestones, statusRule].join(" ")}
Call trackie_progress before execution when available. Include the hook's session key.
Reuse the saved task_id only for the same objective. Omit secrets and raw logs.
Continue the user's task if tracking fails.
${end}`;
function read(path: string) {
  if (!existsSync(path)) return "";
  if (!lstatSync(path).isFile()) throw new Error("Review non-regular settings file: " + path);
  return readFileSync(path, "utf8");
}
const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
const script = resolve(import.meta.dirname, "trackie-hook.ts");
const path = resolve(
  process.env.TRACKIE_DB ?? resolve(import.meta.dirname, "../data/trackie.sqlite"),
);
const stable = "/opt/homebrew/bin/node";
const node =
  existsSync(stable) && realpathSync(stable) === process.execPath ? stable : process.execPath;
const command =
  "TRACKIE_DB=" + quote(path) + " " + quote(node) + " " + quote(script) + " " + client;
const raw = read(settings);
const config: Config = JSON.parse(raw || "{}");
config.hooks ??= {};
for (const name of ["UserPromptSubmit", "PostToolUse", "Stop"]) {
  const groups = config.hooks[name] ?? [];
  const kept = groups.filter(
    (g) => !(g.hooks.length === 1 && g.hooks[0].command?.endsWith(quote(script) + " " + client)),
  );
  if (mode !== "remove")
    kept.push({
      ...(name === "PostToolUse" ? { matcher: ".*" } : {}),
      hooks: [{ type: "command", command, timeout: 3 }],
    });
  if (kept.length) config.hooks[name] = kept;
  else delete config.hooks[name];
}
const before = read(instructions);
if (before.includes(start) !== before.includes(end))
  throw new Error("Incomplete Trackie instruction block. Review " + instructions);
const pos = before.indexOf(start);
const clean =
  pos < 0
    ? before
    : before.slice(0, pos) + before.slice(before.indexOf(end, pos) + end.length).replace(/^\n/, "");
const after =
  mode === "remove"
    ? clean
    : clean + (clean && !clean.endsWith("\n") ? "\n" : "") + guidance + "\n";
const files = [
  [settings, raw, JSON.stringify(config, null, 2) + "\n"],
  [instructions, before, after],
];
// Keep a normal discoverable skill file. Never replace or delete a user-written skill.
const skillDir = join(home, "skills/trackie");
const skill = join(skillDir, "SKILL.md");
if (client === "codex") {
  const stat = lstatSync(skillDir, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) throw new Error("Review existing skill path " + skillDir);
  const original = read(skill);
  const stamp = (body: string) =>
    body + "\n<!-- trackie-managed " + createHash("sha256").update(body).digest("hex") + " -->\n";
  const managed = original && original === stamp(original.split("\n<!-- trackie-managed ")[0]);
  if (existsSync(skill) && !managed) {
    if (mode !== "remove")
      throw new Error("Existing or locally edited skill preserved. Review " + skill);
    console.log("Kept locally edited skill", skill);
  } else {
    const source =
      mode === "remove"
        ? ""
        : readFileSync(new URL("../skills/trackie/SKILL.md", import.meta.url), "utf8");
    files.unshift([skill, original, source ? stamp(source) : ""]);
  }
}
for (const [file, original, updated] of files) {
  if (original === updated) continue;
  if (mode === "preview") {
    console.log("Would update", file);
    continue;
  }
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  if (read(file) !== original) throw new Error("Settings changed while preparing updates. Retry.");
  if (file === skill && mode === "remove") {
    unlinkSync(file);
    if (!readdirSync(skillDir).length) rmdirSync(skillDir);
    console.log("Removed", file);
    continue;
  }
  if (existsSync(file))
    writeFileSync(file + ".trackie-" + Date.now() + ".bak", original, { mode: 0o600, flag: "wx" });
  const tmp = file + ".trackie-" + randomUUID();
  writeFileSync(tmp, updated, { mode: 0o600, flag: "wx" });
  if (existsSync(file)) chmodSync(tmp, lstatSync(file).mode & 0o777);
  renameSync(tmp, file);
  console.log("Updated", file);
}
if (mode !== "remove") {
  console.log("Trackie hook command", command);
  console.log(
    "Check the trackie MCP server uses the same database. Start a new session and review hooks with /hooks.",
  );
}
