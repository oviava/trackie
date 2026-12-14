import { combine } from "zustand/middleware";
import type { Filter } from "./filters";

const defaults = { query: "", agent: "", filter: "all" as Filter, selected: "", expanded: true };

export function overviewStore(initialTask: string) {
  return combine({ ...defaults, selected: initialTask }, (set) => ({
    search: (query: string) => set({ query, selected: "", expanded: true }),
    chooseAgent: (agent: string) => set({ agent, selected: "" }),
    chooseFilter: (filter: Filter) => set({ filter, selected: "", expanded: true }),
    toggleTask: (id: string) => set(({ selected }) => ({ selected: selected === id ? "" : id })),
    toggleFinished: () => set(({ expanded }) => ({ expanded: !expanded, selected: "" })),
    clear: () => set(defaults),
  }));
}
