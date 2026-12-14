import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { runHook, type HookInput } from "../src/tracking-hooks.ts";
import { openStore } from "../src/store.ts";

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "trackie-hooks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "test.sqlite");
  const input = { session_id: "demo-session", turn_id: "t1" };
  const hook = (name: string, props: Partial<HookInput> = {}, offset = 0) =>
    runHook(file, "codex", { ...input, hook_event_name: name, ...props }, Date.now() + offset);
  const start = (turn_id = "t1") => {
    const out = hook("UserPromptSubmit", { turn_id, prompt: "SECRET_PROMPT" });
    assert.ok(out && "hookSpecificOutput" in out);
    return out.hookSpecificOutput.additionalContext;
  };
  return { dir, file, hook, start };
}
void test("create, revise, reconnect, wait and finish across turns", (t) => {
  const { start, file, hook } = fixture(t);
  const prompt = start();
  assert.ok(!prompt.includes("SECRET_PROMPT"));
  const session = prompt.match(/session=([a-f0-9-]+)/)![1];
  const store = openStore(file);
  t.after(() => store.close());
  const first = store.progress({
    title: "Fix CI",
    session,
    now: "Investigating",
    workflow: ["Inspect", "Fix"],
    next: "Fix",
  });
  const task_id = first.item.id;
  assert.deepEqual(first.item.threads, ["codex://threads/demo-session"]);
  assert.ok(start("t2").includes(task_id));
  const second = store.progress({
    task_id,
    session,
    now: "Fixing",
    completed: ["Inspect"],
    workflow: ["Inspect", "Fix", "Test"],
  });
  assert.equal(second.item.history?.length, 2);
  assert.equal(second.item.progress?.completed[0], "Inspect");
  assert.deepEqual(second.item.progress.workflow, ["Inspect", "Fix", "Test"]);
  assert.equal(store.progress({ task_id, session, now: "Fixing" }).changed, false);
  assert.equal(store.progress({ title: "Fix CI", session, now: "Fixing" }).changed, false);
  assert.throws(() =>
    store.progress({ task_id, expectedUpdatedAt: first.item.updatedAt, now: "Stale" }),
  );
  const ask = store.progress({ task_id, session, question: "Which target?" });
  assert.equal(ask.item.status, "Needs input");
  assert.ok(start("t3").includes("Which target?"));
  hook("PostToolUse", { tool_name: "apply_patch", turn_id: "t3" });
  assert.equal(hook("Stop", { turn_id: "t3" }), undefined);
  const done = store.progress({
    task_id,
    session,
    status: "done",
    summary: "Fixed CI",
    artifacts: ["MR !1"],
  });
  assert.equal(done.item.nextAction, "");
  assert.equal(done.item.progress?.question, "");
  assert.equal(done.item.progress?.now, "Fixed CI");
  assert.equal(store.list().length, 0);
  assert.throws(() => store.progress({ task_id, now: "New activity" }));
  store.apply({ action: "remove", id: task_id });
  assert.throws(() => store.progress({ task_id, status: "in_progress" }));
  assert.ok(!start("t4").includes(task_id));
});
void test("reminders require enough work, respect cooldown and stop guard, reset after reports", (t) => {
  const { start, file, hook } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const task_id = db.progress({ title: "Big change", session }).item.id;
  const post = (offset: number) => hook("PostToolUse", { tool_name: "Bash" }, offset);
  for (let i = 0; i < 7; i++) assert.equal(post(310000), undefined);
  assert.ok(post(310000));
  assert.equal(post(320000), undefined);
  assert.ok(post(620000));
  db.progress({ task_id, session, now: "Reviewing" });
  assert.equal(hook("Stop"), undefined);
  hook("PostToolUse", { tool_name: "apply_patch" });
  assert.equal(hook("Stop", { stop_hook_active: true }), undefined);
  assert.equal(hook("Stop", { turn_id: "old" }), undefined);
  const stop = hook("Stop");
  assert.ok(stop && "decision" in stop);
  assert.equal(stop.decision, "block");
  assert.equal(hook("Stop"), undefined);
  assert.ok(!start("t2").includes("SECRET_PROMPT"));
  assert.equal(hook("Stop", { turn_id: "t2" }), undefined);
});
void test("opt out, isolated sessions and duplicate handling", (t) => {
  const { start, file, hook } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const first = db.progress({ title: "Research", session });
  const other = hook("UserPromptSubmit", { session_id: "other" });
  assert.ok(!JSON.stringify(other).includes(first.item.id));
  const existing = db.progress({ title: "Research", now: "Wrong session" });
  assert.equal(existing.changed, false);
  assert.equal(existing.item.progress?.now, "");
  hook("UserPromptSubmit", { prompt: "[no trackie] do something" });
  assert.equal(hook("PostToolUse", { tool_name: "apply_patch" }), undefined);
  assert.equal(hook("Stop"), undefined);
  assert.throws(() => db.progress({ session, task_id: first.item.id, now: "Test" }));
});
void test("installation keeps existing hooks and guidance and runs the actual hook", (t) => {
  const { dir, file } = fixture(t);
  const env = { ...process.env, TRACKIE_SETTINGS_HOME: dir, TRACKIE_DB: file };
  const setup = (mode: string) =>
    execFileSync(process.execPath, ["scripts/setup-tracking.ts", mode, "codex"], { env });
  const settings = join(dir, "hooks.json"),
    guide = join(dir, "AGENTS.md");
  const original = { hooks: { Stop: [{ hooks: [{ type: "command", command: "true" }] }] } };
  writeFileSync(settings, JSON.stringify(original));
  writeFileSync(guide, "# Other instructions\n");
  const skill = join(dir, "skills", "trackie", "SKILL.md");
  setup("preview");
  assert.equal(existsSync(skill), false);
  setup("install");
  const installed = readFileSync(skill, "utf8");
  assert.ok(installed.startsWith(readFileSync("skills/trackie/SKILL.md", "utf8")));
  assert.ok(readFileSync(guide, "utf8").includes(skill));
  setup("install");
  assert.equal(readFileSync(skill, "utf8"), installed);
  const hooks = JSON.parse(readFileSync(settings, "utf8")).hooks;
  assert.equal(hooks.Stop.length, 2);
  assert.equal(hooks.UserPromptSubmit.length, 1);
  const cmd = hooks.UserPromptSubmit[0].hooks[0].command;
  const run = (input: string) => execFileSync("/bin/sh", ["-c", cmd], { input, encoding: "utf8" });
  assert.match(
    run(JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "abc" })),
    /trackie_progress/,
  );
  assert.equal(run("invalid"), "");
  setup("remove");
  assert.equal(existsSync(skill), false);
  assert.deepEqual(JSON.parse(readFileSync(settings, "utf8")), original);
  assert.equal(readFileSync(guide, "utf8"), "# Other instructions\n");
});
void test("a successful MCP receipt can recover an omitted session key", (t) => {
  const { start, file, hook } = fixture(t);
  start();
  const db = openStore(file);
  t.after(() => db.close());
  const receipt = db.progress({ title: "Recover session", now: "Comparing reports" });
  const event = {
    tool_name: "mcp__trackie__trackie_progress",
    tool_response: { structuredContent: receipt },
  };
  hook("PostToolUse", { ...event, tool_response: { ...event.tool_response, isError: true } });
  assert.ok(!start().includes(receipt.item.id));
  hook("PostToolUse", event);
  assert.ok(start("next").includes(receipt.item.id));
  assert.deepEqual(db.list()[0].threads, ["codex://threads/demo-session"]);
  hook("UserPromptSubmit", { prompt: "[no trackie] keep private", turn_id: "skip" });
  hook("PostToolUse", { ...event, turn_id: "skip" });
  assert.ok(start("resume").includes(receipt.item.id));
});

void test("the workflow drives Up next across reports, restored sessions and changes of plan", (t) => {
  const { start, file } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const ticket = "https://jira.example.org/browse/ABC-20";
  const first = db.progress({
    session,
    title: "Connector patch",
    status: "review",
    question: "Approve the patch?",
    workflow: ["Patch", "Review", "Open MRs", "CI", "Merge"],
    completed: ["Patch"],
    currentStep: "Review",
    now: "Patch committed",
    next: "Merge after CI",
    artifacts: [ticket, "Provider 1234567"],
    references: [ticket, "Design notes"],
  }).item;
  assert.equal(first.nextAction, "Open MRs");
  assert.equal(first.history?.[0].next, "Open MRs");
  assert.deepEqual(first.progress?.artifacts, ["Provider 1234567"]);
  assert.deepEqual(first.progress?.references, [ticket, "Design notes"]);
  const task_id = first.id;
  assert.match(start("second"), /"currentStep":"Review","next":"Open MRs"/);
  assert.throws(
    () => db.apply({ action: "update", id: task_id, nextAction: "Skip review" }),
    /workflow/,
  );
  const revised = db.progress({
    task_id,
    status: "in_progress",
    workflow: ["Patch", "Review", "Open MRs", "CI", "Verify callback", "Merge"],
    completed: ["Patch", "Review", "CI"],
    now: "Preparing the MRs",
  }).item;
  assert.equal(revised.progress?.currentStep, "Open MRs");
  assert.equal(revised.nextAction, "Verify callback");
  assert.deepEqual(revised.progress?.references, [ticket, "Design notes"]);
  const last = db.progress({
    task_id,
    completed: ["Patch", "Review", "Open MRs", "CI", "Verify callback"],
  }).item;
  assert.equal(last.nextAction, "");
  assert.equal(last.progress?.currentStep, "Merge");
  const free = db.progress({ task_id, workflow: [], next: "Publish release notes" }).item;
  assert.equal(free.nextAction, "Publish release notes");
  assert.equal(free.progress?.currentStep, undefined);
});

void test("reports reject contradictions without changing saved work, history or sessions", (t) => {
  const { file, start } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const first = db.progress({
    session,
    title: "Check callback",
    workflow: ["Assess", "Test", "Publish"],
    currentStep: "Test",
    completed: ["Assess"],
    now: "Checking callback",
    note: "Checking local configuration",
  }).item;
  const task_id = first.id;
  for (const [input, reason] of [
    [{ workflow: ["Assess", "Test", " test "] }, /distinct/],
    [{ completed: ["Assess", "Assess"] }, /once/],
    [{ workflow: ["Assess again", "Test"] }, /completed\[0\]/],
    [{ currentStep: "Check" }, /exactly/],
    [{ currentStep: "Assess" }, /already completed/],
    [{ completed: ["Assess", "Test", "Publish"] }, /No unfinished/],
    [{ status: "waiting" }, /person or event/],
    [{ status: "in_progress", options: ["approve"] }, /user question/],
    [{ status: "review" }, /question/],
    [{ status: "needs_input", now: "Choosing" }, /question/],
    [{ status: "done" }, /summary/],
    [{ status: "done", summary: "All good", next: "Publish" }, /Omit currentStep/],
  ] as const) {
    assert.throws(() => db.progress({ session, task_id, ...input }), reason);
    assert.deepEqual(db.list()[0], first);
  }
  const review = db.progress({
    task_id,
    status: "review",
    question: "Do you approve?",
    options: ["Yes", "Revise"],
    note: "Tests passed",
  }).item;
  assert.equal(review.status, "Review");
  const changes = db.progress({ task_id, status: "in_progress", now: "Reworking feedback" }).item;
  assert.equal(changes.progress?.question, "");
  assert.equal(changes.progress?.options, undefined);
  assert.equal(changes.progress?.note, "");
  const waiting = db.progress({ task_id, status: "waiting", now: "Waiting for CI" }).item;
  assert.equal(waiting.status, "Waiting");
  const finished = db.progress({
    task_id,
    status: "done",
    summary: "Checks passed and published",
    completed: ["Assess", "Test", "Publish"],
  });
  assert.equal(finished.feedback, undefined);
  assert.equal(finished.item.status, "Done");
  assert.equal(finished.item.progress?.currentStep, undefined);
});
void test("edited skill files survive reinstall and removal", (t) => {
  const { dir, file } = fixture(t);
  const setup = (mode: string) =>
    execFileSync(process.execPath, ["scripts/setup-tracking.ts", mode, "codex"], {
      env: { ...process.env, TRACKIE_SETTINGS_HOME: dir, TRACKIE_DB: file },
      stdio: "pipe",
    });
  setup("install");
  const skill = join(dir, "skills", "trackie", "SKILL.md");
  const edited = readFileSync(skill, "utf8") + "Local guidance";
  writeFileSync(skill, edited);
  assert.throws(() => setup("install"), /locally edited/);
  setup("remove");
  assert.equal(readFileSync(skill, "utf8"), edited);
});

void test("Foreman worker events leave the intake task and reminders with the coordinator", (t) => {
  const { start, file, hook } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const root = db.progress({
    session,
    title: "Investigate connector",
    workflow: ["Investigate", "Choose route"],
    currentStep: "Investigate",
    now: "Research underway",
  }).item;
  const other = db.progress({ title: "Unrelated work" });
  for (const worker of [{ agent_id: "researcher" }, { agent_type: "implementer" }]) {
    assert.equal(
      hook("UserPromptSubmit", {
        ...worker,
        turn_id: "worker",
        prompt: "[no trackie] Return findings to Foreman.",
      }),
      undefined,
    );
    assert.equal(
      hook("PostToolUse", {
        ...worker,
        tool_name: "trackie_progress",
        tool_response: { structuredContent: other },
      }),
      undefined,
    );
    assert.equal(hook("PostToolUse", { ...worker, tool_name: "apply_patch" }), undefined);
    assert.equal(hook("Stop", worker), undefined);
  }
  assert.equal(hook("Stop"), undefined);
  const next = start("second");
  assert.ok(next.includes(root.id));
  assert.ok(!next.includes(other.item.id));
  assert.deepEqual(db.list({ query: other.item.id })[0].threads, []);
  assert.equal(
    db.progress({
      session,
      task_id: root.id,
      completed: ["Investigate"],
      currentStep: "Choose route",
      now: "Checking scope",
    }).item.history?.length,
    2,
  );
});

void test("Foreman templates respect scope and revisions replace only the chosen plan", (t) => {
  const { start, file } = fixture(t);
  const session = start().match(/session=([a-f0-9-]+)/)![1];
  const db = openStore(file);
  t.after(() => db.close());
  const templates = {
    "foreman-research": ["Research", "Report findings"],
    "foreman-plan": ["Research", "Classification", "Plan implementation", "Deliver plan"],
    "foreman-answer": ["Research", "Classification", "Report findings"],
    "foreman-local": [
      "Research",
      "Classification",
      "Plan implementation",
      "Implement changes",
      "Verify integration",
      "Independent review",
      "Deliver",
    ],
  };
  for (const [workflowTemplate, steps] of Object.entries(templates)) {
    const { item } = db.progress({
      workflowTemplate,
      title: workflowTemplate,
      currentStep: "Research",
      worker: "Researcher",
    });
    assert.deepEqual(item.progress?.workflow, steps);
    assert.equal(item.nextAction, steps[1]);
    assert.equal(item.progress?.agent, "Foreman");
  }
  assert.throws(
    () => db.progress({ title: "Conflict", workflow: ["Inspect"], workflowTemplate: "foreman" }),
    /never both/,
  );
  const item = db.progress({
    session,
    title: "Investigate SDK",
    project: "ABC-589",
    currentStep: "Research",
    workflowTemplate: "foreman",
    worker: "Researcher",
    now: "Checking release notes",
    finding: "Version confirmed",
  }).item;
  const task_id = item.id;
  assert.equal(item.progress?.workflow.length, 8);
  assert.equal(db.list({ query: "ABC-589" })[0].id, task_id);
  assert.equal(db.list({ query: "Version confirmed" })[0].id, task_id);
  assert.ok(start("resume").includes("Create draft MRs"));
  const classification = db.progress({
    session,
    task_id,
    currentStep: "Classification",
    completed: ["Research"],
    worker: "Classifier",
    now: "Checking scope",
  }).item;
  assert.equal(classification.progress?.agent, "Foreman");
  assert.equal(classification.progress?.finding, undefined);
  assert.equal(classification.progress?.workflow.length, 8);
  const changed = db.progress({
    session,
    task_id,
    workflowTemplate: "foreman-duplicate",
    completed: ["Research", "Classification"],
    currentStep: "Verify existing implementation",
  }).item;
  assert.deepEqual(changed.progress?.workflow, [
    "Research",
    "Classification",
    "Verify existing implementation",
    "Report findings",
  ]);
  assert.equal(changed.progress?.worker, undefined);
  assert.equal(changed.progress?.now, "Verify existing implementation");
  assert.equal(changed.nextAction, "Report findings");
  assert.equal(changed.history?.length, 3);
  assert.deepEqual(changed.threads, item.threads);
  const custom = db.progress({
    session,
    task_id,
    workflow: ["Research", "Classification", "Approve changes", "Implement locally"],
    currentStep: "Approve changes",
    status: "needs_input",
    question: "Prepare a local patch?",
  }).item;
  assert.equal(custom.nextAction, "Implement locally");
  assert.deepEqual(custom.progress?.completed, ["Research", "Classification"]);
});
