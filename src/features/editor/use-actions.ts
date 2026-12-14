import { useLocalStore } from "@/hooks/use-local-store";
import type { Item } from "@/model";
import type { Save } from "../dashboard/items";

type Panel = "edit" | "links" | null;
export function useActions(item: Item, save: Save) {
  const [{ panel, thread }, set] = useLocalStore(() => ({ panel: null as Panel, thread: "" }));
  return {
    panel,
    thread,
    restore: () => save({ action: "restore", id: item.id }),
    toggle: (next: Panel) => set({ panel: panel === next ? null : next }),
    close: () => set({ panel: null }),
    setThread: (value: string) => set({ thread: value }),
    link: () => save({ action: "link", id: item.id, thread }, () => set({ thread: "" })),
    unlink: (url: string) => save({ action: "unlink", id: item.id, thread: url }),
  };
}
