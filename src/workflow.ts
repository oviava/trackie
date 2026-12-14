import type { Progress, Status } from "./model.ts";

// Both the compact row and the expanded trail use the same positions, even
// for snapshots from older MCP servers that also saved a free-form "next".
export function workflowPosition(progress: Progress | undefined, status: Status) {
  const steps = progress?.workflow ?? [];
  const completed = new Set(progress?.completed);
  const finished = steps.map((step) => completed.has(step));
  const named = steps.findIndex(
    (step, index) => !finished[index] && step === (progress?.currentStep || progress?.now),
  );
  const current = status === "Done" ? -1 : named >= 0 ? named : finished.indexOf(false);
  const upcoming = current < 0 ? -1 : finished.indexOf(false, current + 1);
  return { steps, finished, current, upcoming };
}

export function nextFor(progress: Progress | undefined, status: Status, fallback: string) {
  if (!progress?.workflow.length) return fallback;
  const { steps, upcoming } = workflowPosition(progress, status);
  return steps[upcoming] ?? "";
}

export function issueKey(value: string) {
  try {
    if (!/^https?:\/\//i.test(value)) return undefined;
    const url = new URL(value);
    return url.pathname.match(/\/browse\/([a-z][a-z0-9_]*-\d+)\/?$/i)?.[1];
  } catch {
    return undefined;
  }
}

// Old agents used artifacts for both background tickets and deliverables.
export function groupResources(progress: Progress) {
  const references = new Set(progress.references ?? []);
  const outputs = new Set<string>();
  for (const value of progress.artifacts) {
    if (issueKey(value)) references.add(value);
    else if (!references.has(value)) outputs.add(value);
  }
  return { outputs: [...outputs], references: [...references] };
}

// A template seeds the same editable list as a hand-written workflow. It never
// runs an action or supplies evidence that a step has finished.
const intake = ["Research", "Classification"];
const implementation = [
  ...intake,
  "Plan implementation",
  "Implement changes",
  "Verify integration",
];
export const workflowTemplates = {
  foreman: [...implementation, "Create draft MRs", "Independent review", "Deliver"],
  "foreman-local": [...implementation, "Independent review", "Deliver"],
  "foreman-plan": [...intake, "Plan implementation", "Deliver plan"],
  "foreman-research": ["Research", "Report findings"],
  "foreman-answer": [...intake, "Report findings"],
  "foreman-duplicate": [...intake, "Verify existing implementation", "Report findings"],
} as const;

// Keep the stage consistent across the dashboard, text list and inline app.
// A wait should still name the blocker and a finished task should give its result.
export function overviewNow(progress: Progress | undefined, status: Status) {
  if (!progress) return "";
  if (status === "Done") return progress.summary;
  if (status === "Waiting") return progress.now;
  const { steps, current } = workflowPosition(progress, status);
  return steps[current] || progress.now || progress.question;
}
