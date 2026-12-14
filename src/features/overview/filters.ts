import type { Task } from "./task";

export const filters = [
  ["all", "All"],
  ["ask", "Needs you"],
  ["run", "Running"],
  ["wait", "Waiting"],
  ["saved", "Saved"],
  ["done", "Done"],
] as const;
export type Filter = (typeof filters)[number][0];

type Criteria = { query: string; agent: string; filter: Filter };

export function filterTasks(tasks: Array<Task>, { query, agent, filter }: Criteria, now: number) {
  const agents = Array.from(
    new Set(
      tasks
        .map((t) => t.agent || "Unassigned")
        .concat(agent)
        .filter(Boolean),
    ),
  ).sort();
  const needle = query.trim().toLowerCase();
  const found = tasks.filter(
    (t) =>
      (!agent || agent === (t.agent || "Unassigned")) &&
      [
        t.item.title,
        t.agent,
        t.project,
        t.item.id,
        t.item.status,
        t.activity,
        t.item.nextAction,
        t.item.progress?.worker,
        t.item.progress?.finding,
        t.item.progress?.note,
        t.item.progress?.question,
        t.item.progress?.now,
        ...(t.item.progress?.artifacts ?? []),
        ...(t.item.progress?.references ?? []),
        ...t.item.threads,
        ...t.steps,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const count = (key: Filter) =>
    key === "all" ? found.length : found.filter((t) => t.kind === key).length;
  const done = found.filter((t) => t.kind === "done");
  const today = done.every(
    (t) => new Date(t.item.updatedAt).toDateString() === new Date(now).toDateString(),
  );
  const current = found.filter((t) => (filter === "all" ? t.kind !== "done" : t.kind === filter));

  return {
    agents,
    current,
    done,
    today,
    filtered: !!needle || !!agent || filter !== "all",
    hasResults: count(filter) > 0,
    options: filters
      .filter(([key]) => key !== "saved" || filter === key || tasks.some((t) => t.kind === key))
      .map(([key, label]) => ({ key, label, count: count(key) })),
  };
}
