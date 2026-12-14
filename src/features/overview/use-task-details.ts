import { useLocalStore } from "@/hooks/use-local-store";
import { groupResources } from "@/workflow";
import type { Task } from "./task";

function trailBounds({ steps, classes, current, upcoming }: Task, full: boolean) {
  const planned = classes.filter((c) => !c).length;
  const compact = steps.length > 6 && current >= 0;
  const first =
    compact && !full && classes.slice(0, current).every((c) => c === "past") ? current : 0;
  const last = compact && !full && upcoming >= 0 ? upcoming + 1 : steps.length;
  return { planned, compact, first, last };
}

export function useTaskDetails(task: Task) {
  const [{ log, full }, set] = useLocalStore(() => ({ log: false, full: true }));
  const { item, kind, activity, next } = task;
  const { progress, history } = item;
  const outputs = progress ? groupResources(progress).outputs : [];
  const details =
    progress && kind !== "done"
      ? [
          ["Agent", progress.worker],
          [
            "Activity",
            progress.now === activity || progress.now === progress.question ? "" : progress.now,
          ],
          ["Finding", progress.finding],
        ].filter(([, value]) => !!value)
      : [];
  const copy = [
    progress?.question,
    kind === "done" ? progress?.now : undefined,
    progress?.note,
    progress?.summary,
    progress?.workflow.length ? undefined : item.nextAction,
  ].filter(
    (s, i, a) =>
      s && s !== activity && s !== next && !details.some(([, v]) => v === s) && a.indexOf(s) === i,
  );
  return {
    item,
    history,
    outputs,
    details,
    copy,
    log,
    toggleHistory: () => set({ log: !log }),
    trail: {
      ...trailBounds(task, full),
      full,
      toggle: () => set({ full: !full }),
    },
  };
}
