import { overviewNow, workflowPosition } from "@/workflow";
import {
  BookOpen,
  Bookmark,
  Braces,
  CircleCheck,
  CircleDashed,
  Clock3,
  FileText,
  Fingerprint,
  GitBranch,
  GitPullRequest,
  ListTodo,
  MemoryStick,
  MessageCircleQuestionMark,
  NotebookPen,
  Rocket,
  Video,
} from "lucide-react";
import type { Item, Status } from "@/model";

export const kinds = {
  "Needs input": "ask",
  Review: "ask",
  "In progress": "run",
  Waiting: "wait",
  Saved: "saved",
  Done: "done",
} as const satisfies Record<Status, string>;
export const signals = {
  ask: MessageCircleQuestionMark,
  run: CircleDashed,
  wait: Clock3,
  done: CircleCheck,
  saved: Bookmark,
};
const symbols: Array<[RegExp, typeof ListTodo]> = [
  [/video|playback/i, Video],
  [/auth|login/i, Fingerprint],
  [/release notes/i, NotebookPen],
  [/release|deploy/i, Rocket],
  [/memory|heap/i, MemoryStick],
  [/refactor|validation/i, Braces],
  [/docs|document/i, BookOpen],
  [/pipeline|build/i, GitBranch],
  [/report|research|summar/i, FileText],
  [/fix|merge|\bmr\b/i, GitPullRequest],
];
export function describe(item: Item) {
  const p = item.progress;
  const parts = item.title.match(/^([^:]{1,28}):\s+(.+)$/);
  const project = p?.project || parts?.[1];
  const agent = p?.agent || (item.threads.length ? "Codex" : "");
  const title =
    parts && project === parts[1] ? parts[2][0].toUpperCase() + parts[2].slice(1) : item.title;
  const Icon = symbols.find(([pattern]) => pattern.test(item.title))?.[1] ?? ListTodo;
  const kind = kinds[item.status];
  const { steps, finished, current, upcoming } = workflowPosition(p, item.status);
  const activity =
    kind === "ask" &&
    current < 0 &&
    p?.question &&
    p.question.length > 52 &&
    (!p.now || p.now === p.question)
      ? "Your input"
      : overviewNow(p, item.status) || item.status;
  // Older rows can contain a handover paragraph ending in a single explicit action.
  const action =
    !p &&
    item.nextAction.match(
      /.+[.!?]\s+((?:Check|Verify|Review|Confirm|Run|Open|Ask|Test|Update|Send|Compare)\s+[^.!?]+)[.!?]?$/i,
    );
  const next =
    kind === "done"
      ? ""
      : steps.length
        ? (steps[upcoming] ?? "")
        : action
          ? action[1]
          : item.nextAction;
  const classes = steps.map((_, i) => (finished[i] ? "past" : i === current ? "present" : ""));
  return {
    item,
    kind,
    Icon,
    agent,
    project,
    title,
    activity,
    next,
    steps,
    classes,
    current,
    upcoming,
    Signal: signals[kind],
  };
}
export type Task = ReturnType<typeof describe>;
export function since(iso: string, now: number) {
  const mins = Math.floor((now - Date.parse(iso)) / 60000);
  if (mins < 1) return "Now";
  if (mins < 60) return mins + "m";
  if (mins < 1440) return Math.floor(mins / 60) + "h";
  if (mins < 43200) return Math.floor(mins / 1440) + "d";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
