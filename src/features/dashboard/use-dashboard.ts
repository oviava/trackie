import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Item } from "@/model";
import { useLocalStore } from "@/hooks/use-local-store";
import { itemsKey, itemsQuery, saveItem, type ListView, type Change } from "./items";

function initialState() {
  const initialTask =
    typeof window === "undefined" ? "" : (new URLSearchParams(location.search).get("reply") ?? "");
  return { view: "all" as ListView, initialTask, adding: false, notice: "" };
}

export function useDashboard() {
  const [{ view, initialTask, adding, notice }, set] = useLocalStore(initialState);
  const main = view === "all";
  const client = useQueryClient();
  const list = useQuery(itemsQuery(view));
  const change = useMutation({
    mutationFn: saveItem,
    onMutate: () => set({ notice: "" }),
    onSuccess: () => client.invalidateQueries({ queryKey: itemsKey }),
  });

  // Also refresh when switching windows without a document visibility change.
  useEffect(() => {
    const onFocus = () =>
      void client.refetchQueries({ queryKey: itemsKey, type: "active" }, { cancelRefetch: false });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [client]);

  const scrolled = useRef(false);
  useEffect(() => {
    if (!initialTask || !main || !list.data || scrolled.current) return;
    scrolled.current = true;
    document.getElementById("task-" + initialTask)?.scrollIntoView({ block: "center" });
  }, [list.data, initialTask, main]);

  return {
    items: list.data ?? null,
    now: list.dataUpdatedAt,
    initialTask: main ? initialTask : "",
    view,
    adding,
    notice,
    busy: change.isPending,
    receipt: change.data,
    error: change.error?.message || (list.isError ? "Could not refresh My work. Retrying…" : ""),
    toggleArchive: (item: Item) =>
      change.mutate({
        action: item.archivedAt ? "unarchive" : "archive",
        id: item.id,
        expectedUpdatedAt: item.updatedAt,
      }),
    toggleAdding: () => set(({ adding }) => ({ adding: !adding })),
    closeEditor: () => set({ adding: false }),
    showView: (view: ListView) => {
      change.reset();
      set({ view, adding: false, notice: "" });
    },
    dismiss: () => {
      set({ notice: "" });
      if (!change.isPending) change.reset();
    },
    notify: (message: string) => {
      if (!change.isPending) change.reset();
      set({ notice: message });
    },
    save: (input: Change, onSuccess?: () => void) => {
      change.mutate(input, { onSuccess });
    },
  };
}
export type DashboardModel = ReturnType<typeof useDashboard>;
