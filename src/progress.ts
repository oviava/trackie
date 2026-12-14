import { ProgressError } from "./store-errors.ts";
import { revision } from "./revision.ts";
import { checkProgress, reportFeedback } from "./check-progress.ts";
import { groupResources, nextFor, workflowPosition, workflowTemplates } from "./workflow.ts";
import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  progressInput,
  type Item,
  type Progress,
  type Receipt,
  type Status,
  report,
  savedProgress,
} from "./model.ts";

export function initProgress(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS progress (
      itemId TEXT PRIMARY KEY REFERENCES items(id), state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reports (
      itemId TEXT NOT NULL REFERENCES items(id), at TEXT NOT NULL,
      status TEXT NOT NULL, now TEXT NOT NULL, next TEXT NOT NULL, note TEXT NOT NULL,
      PRIMARY KEY(itemId, at)
    );
    CREATE TABLE IF NOT EXISTS tracking_sessions (
      hostId TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, itemId TEXT REFERENCES items(id),
      turn TEXT NOT NULL, lastReport INTEGER NOT NULL, lastReminder INTEGER NOT NULL DEFAULT 0,
      calls INTEGER NOT NULL DEFAULT 0, edited INTEGER NOT NULL DEFAULT 0,
      nudged INTEGER NOT NULL DEFAULT 0, lastSeen INTEGER NOT NULL
    );
  `);
}
const historySchema = report.array();

export function readProgress(db: DatabaseSync, id: string) {
  const row = db.prepare("SELECT state FROM progress WHERE itemId=?").get(id);
  if (!row) return {};
  const history = db
    .prepare("SELECT at,status,now,next,note FROM reports WHERE itemId=? ORDER BY at DESC LIMIT 12")
    .all(id);
  return {
    progress: savedProgress.parse(JSON.parse(String(row.state))),
    history: historySchema.parse(history),
  };
}
const statusMap = {
  in_progress: "In progress",
  needs_input: "Needs input",
  waiting: "Waiting",
  review: "Review",
  done: "Done",
} satisfies Record<string, Status>;
const empty: Progress = {
  now: "",
  workflow: [],
  completed: [],
  note: "",
  question: "",
  summary: "",
  artifacts: [],
};
export function titleKey(title: string) {
  return title.normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
}

// Caller holds BEGIN IMMEDIATE. Save the snapshot, history and reminder reset together.
export function saveProgress(
  db: DatabaseSync,
  load: (id: string) => Item,
  raw: unknown,
  time: number,
  source: "agent" | "queued-reply" = "agent",
): Receipt {
  const input = progressInput.parse(raw);
  if (input.workflowTemplate) {
    if (input.workflow !== undefined)
      throw new ProgressError({
        message:
          "Trackie rejected the report. Choose workflowTemplate or an explicit workflow, never both.",
      });
    input.workflow = [...workflowTemplates[input.workflowTemplate]];
    input.agent ??= "Foreman";
  }
  const binding = input.session
    ? db.prepare("SELECT hostId,itemId FROM tracking_sessions WHERE token=?").get(input.session)
    : undefined;
  if (input.session && !binding)
    throw new ProgressError({
      message: "Trackie session expired. Omit session and use the saved task_id.",
    });
  if (!input.task_id && !input.title)
    throw new ProgressError({
      message: "Trackie needs title for new work or task_id for updates.",
    });
  let id = input.task_id;
  if (!id) {
    const same = db
      .prepare("SELECT id FROM items WHERE titleKey=? AND removedAt IS NULL")
      .get(titleKey(input.title!));
    if (same) {
      if (binding?.itemId !== same.id)
        return { action: "existing", changed: false, item: load(String(same.id)) };
      id = String(same.id);
    }
  }
  const old = id ? load(id) : undefined;
  if (old?.removedAt) throw new ProgressError({ message: "Restore this item before editing it." });
  if (input.expectedUpdatedAt && input.expectedUpdatedAt !== old?.updatedAt)
    throw new ProgressError({
      message:
        "Work item changed. Read trackie_list by ID and reconcile the latest revision before retrying.",
    });
  if (old?.status === "Done" && input.status === undefined)
    throw new ProgressError({
      message: "Trackie needs an explicit status to change completed work.",
    });
  const status = input.status
    ? statusMap[input.status]
    : input.question
      ? "Needs input"
      : (old?.status ?? "In progress");
  const previous = old?.progress ?? empty;
  const question =
    status === "Needs input" || status === "Review"
      ? (input.question ?? (old?.status === status ? previous.question : ""))
      : "";
  const now =
    input.now ??
    (status === "Done"
      ? (input.summary ?? "")
      : question || (old?.status !== status ? "" : previous.now));
  const host = String(binding?.hostId ?? "").split(":")[0];
  const progress: Progress = {
    agent:
      input.agent ??
      previous.agent ??
      (host === "codex" ? "Codex" : host === "claude" ? "Claude" : undefined),
    project: input.project ?? previous.project,
    currentStep: input.currentStep ?? previous.currentStep,
    now,
    question,
    options:
      status === "Needs input" || status === "Review"
        ? (input.options ?? (question === previous.question ? previous.options : undefined))
        : undefined,
    note: input.note ?? (old?.status === status ? previous.note : ""),
    summary: input.summary ?? (status === "Done" ? previous.summary : ""),
    workflow: input.workflow ?? previous.workflow,
    completed: input.completed ?? (input.workflow?.length === 0 ? [] : previous.completed),
    artifacts: input.artifacts ?? previous.artifacts,
    references: input.references ?? previous.references,
  };
  // A queued reply is already in Codex. Old workflow labels must not prevent
  // recording its delivery while agents migrate to the stricter reporting rules.
  if (source === "agent") checkProgress(input, progress, status);
  if (progress.workflow.length) {
    const { steps, current } = workflowPosition(progress, status);
    progress.currentStep = steps[current];
  } else if (input.workflow) {
    progress.currentStep = undefined;
  }
  if (
    progress.currentStep !== previous.currentStep &&
    !input.now &&
    !question &&
    status !== "Done"
  ) {
    progress.now = progress.currentStep ?? "";
  }
  // A handoff must not attribute new work to the last worker.
  const sameStage = status === old?.status && progress.currentStep === previous.currentStep;
  if (status !== "Done") {
    progress.worker = (input.worker ?? (sameStage ? previous.worker : undefined)) || undefined;
    progress.finding = (input.finding ?? (sameStage ? previous.finding : undefined)) || undefined;
  }
  const resources = groupResources(progress);
  if (resources.references.length > 32)
    throw new ProgressError({
      message: "Trackie needs at most 32 references. Include only relevant links.",
    });
  progress.artifacts = resources.outputs;
  progress.references = resources.references.length ? resources.references : undefined;
  const next = nextFor(
    progress,
    status,
    status === "Done" ? "" : (input.next ?? (input.workflow ? "" : (old?.nextAction ?? ""))),
  );
  const feedback = reportFeedback(input, progress, status, next);
  const name = input.title ?? old!.title;
  const state = JSON.stringify(savedProgress.parse(progress));
  const changed =
    !old ||
    old.title !== name ||
    old.status !== status ||
    old.nextAction !== next ||
    state !== JSON.stringify(old.progress);
  const at = revision(time, old?.updatedAt);
  id ??= randomUUID();
  if (changed) {
    if (old)
      db.prepare(
        "UPDATE items SET title=?, titleKey=?, status=?, nextAction=?, updatedAt=? WHERE id=?",
      ).run(name, titleKey(name), status, next, at, id);
    else
      db.prepare(
        "INSERT INTO items(id,title,titleKey,status,nextAction,updatedAt) VALUES(?,?,?,?,?,?)",
      ).run(id, name, titleKey(name), status, next, at);
    db.prepare(
      "INSERT INTO progress VALUES(?,?) ON CONFLICT(itemId) DO UPDATE SET state=excluded.state",
    ).run(id, state);
    db.prepare("INSERT INTO reports VALUES(?,?,?,?,?,?)").run(
      id,
      at,
      status,
      progress.now,
      next,
      [input.finding, input.note].filter(Boolean).join(" · "),
    );
  }
  if (binding) bindSession(db, String(binding.hostId), id, time);
  return { action: "progress", changed, item: load(id), ...(feedback.length ? { feedback } : {}) };
}

export function bindSession(db: DatabaseSync, hostId: string, id: string, time: number) {
  db.prepare(
    "UPDATE tracking_sessions SET itemId=?,calls=0,edited=0,lastReport=? WHERE hostId=?",
  ).run(id, time, hostId);
  if (hostId.startsWith("codex:") && /^[a-z0-9_-]+$/i.test(hostId.slice(6))) {
    db.prepare("INSERT OR IGNORE INTO threads(url,itemId) VALUES(?,?)").run(
      "codex://threads/" + hostId.slice(6),
      id,
    );
  }
}
