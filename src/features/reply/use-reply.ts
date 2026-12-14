import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalStore } from "@/hooks/use-local-store";
import { localThread, type Item } from "@/model";
import { itemsKey } from "../dashboard/items";
import { sendReply } from "./send-reply";

const emptyDraft = { open: false, message: "", target: "", revision: "" };

export function useReply(item: Item, initiallyOpen: boolean, notify: (message: string) => void) {
  const [{ open, message, target, revision }, set] = useLocalStore(() => ({
    ...emptyDraft,
    open: initiallyOpen,
  }));
  const field = useRef<HTMLTextAreaElement>(null);
  const client = useQueryClient();
  const mutationKey = ["reply", item.id];
  const reply = useMutation({
    mutationKey,
    mutationFn: sendReply,
    onSuccess(notice) {
      set(emptyDraft);
      notify(notice);
    },
    onSettled: () => client.invalidateQueries({ queryKey: itemsKey }),
  });
  const targets = item.threads.filter((url) => localThread.safeParse(url).success);
  const decision = item.status === "Needs input" || item.status === "Review";
  const selected = target || (targets.length === 1 ? targets[0] : "");
  const destination =
    item.status !== "Done" && (decision || open) && targets.includes(selected) ? selected : "";
  const stale = !!revision && revision !== item.updatedAt;
  const sending = reply.isPending;
  const blocked = sending || stale || !message.trim() || !destination;
  function draft(text: string) {
    reply.reset();
    set({ message: text, revision: revision || item.updatedAt });
  }
  return {
    item,
    decision,
    targets,
    destination,
    open,
    message,
    target,
    sending,
    stale,
    blocked,
    field,
    error: reply.error?.message,
    show: () => set({ open: true }),
    chooseThread: (url: string) => set({ target: url, revision: revision || item.updatedAt }),
    draft,
    suggest: (text: string) => {
      draft(text);
      field.current?.focus();
    },
    clear: () => {
      reply.reset();
      set(emptyDraft);
    },
    keepDraft: () => {
      reply.reset();
      set({ revision: item.updatedAt, target: targets.includes(target) ? target : "" });
    },
    send: () => {
      if (blocked || client.isMutating({ mutationKey })) return;
      reply.mutate({
        action: "sendToCodex",
        id: item.id,
        thread: destination,
        message,
        expectedUpdatedAt: revision,
        requestId: crypto.randomUUID(),
      });
    },
  };
}
