import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import { connectBridge, replaceRow, type StatusChange, type WorkList } from "./bridge";
import { needsAttention } from "./contract";

const captions = { active: "Active work", attention: "Needs input & review", all: "All work" };
const listKey = ["host-work-list"];
const mutationKey = ["host-status"];

export function useWorkList() {
  const client = useQueryClient();
  // The host pushes snapshots. This app never fetches the dashboard API.
  const { data: list, dataUpdatedAt } = useQuery<WorkList>({
    queryKey: listKey,
    queryFn: skipToken,
  });
  const [{ hostError }, set] = useLocalStore(() => ({ hostError: "" }));
  const bridge = useRef<ReturnType<typeof connectBridge> | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const connection = connectBridge(
      (snapshot) => {
        set({ hostError: "" });
        client.setQueryData(listKey, snapshot);
      },
      (hostError) => set({ hostError }),
    );
    bridge.current = connection;
    return () => {
      bridge.current = null;
      connection.close();
    };
  }, [client, set]);

  const change = useMutation({
    mutationKey,
    mutationFn(input: StatusChange) {
      if (!bridge.current) throw new Error("Could not connect to Trackie. Open My work again.");
      return bridge.current.changeStatus(input);
    },
    onMutate: () => set({ hostError: "" }),
    onSuccess({ updated }) {
      client.setQueryData<WorkList>(listKey, (current) => current && replaceRow(current, updated));
    },
  });

  useLayoutEffect(() => {
    if (!change.data) return;
    if (change.data.undo) undoButton.current?.focus();
    else heading.current?.focus();
  }, [change.data]);

  const visible = list?.items.filter(({ status }) => {
    if (list.view === "attention") return needsAttention(status);
    return list.view === "all" || status !== "Done";
  });
  return {
    items: visible ?? null,
    now: dataUpdatedAt,
    subtitle: list && captions[list.view],
    heading,
    undoButton,
    error: hostError || change.error?.message,
    pending: change.isPending,
    result: change.data,
    changeStatus: (input: StatusChange) => {
      if (client.isMutating({ mutationKey }) || input.status === input.item.status) return;
      change.mutate(input);
    },
    openLink: (url: string) => void bridge.current?.openLink(url),
  };
}
