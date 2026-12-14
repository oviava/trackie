import { useMemo } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import type { Item } from "@/model";
import { describe } from "./task";
import { filterTasks } from "./filters";
import { overviewStore } from "./overview-store";

export function useOverview(items: Array<Item> | null, now: number, initialTask = "") {
  const [state] = useLocalStore(overviewStore(initialTask));
  const tasks = useMemo(() => items?.map(describe) ?? [], [items]);
  return { ...state, ...filterTasks(tasks, state, now) };
}

export type OverviewModel = ReturnType<typeof useOverview>;
