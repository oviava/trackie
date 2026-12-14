import { useId, type SubmitEvent } from "react";
import { status, type Item } from "@/model";
import { useLocalStore } from "@/hooks/use-local-store";
import type { Save } from "../dashboard/items";

export type EditorProps = {
  item?: Item;
  save: Save;
  busy: boolean;
  close: () => void;
};

export function useEditor({ item, save, busy, close }: EditorProps) {
  const formId = useId();
  // Polling may change the row. Submit against the revision the user started editing.
  const [draft, set] = useLocalStore(() => ({
    id: item?.id,
    expectedUpdatedAt: item?.updatedAt,
    hasWorkflow: !!item?.progress?.workflow.length,
    title: item?.title ?? "",
    status: item?.status ?? "Saved",
    nextAction: item?.nextAction ?? "",
    thread: "",
  }));

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const { id, expectedUpdatedAt, title, status, nextAction } = draft;
    const thread = draft.thread.trim();
    const fields = { title, status, nextAction };
    save(
      id
        ? { action: "update", id, expectedUpdatedAt, ...fields }
        : { action: "add", ...fields, ...(thread ? { thread } : {}) },
      close,
    );
  }
  return {
    draft,
    formId,
    busy,
    close,
    submit,
    setTitle: (title: string) => set({ title }),
    setStatus: (value: string) => set({ status: status.parse(value) }),
    setNextAction: (nextAction: string) => set({ nextAction }),
    setThread: (thread: string) => set({ thread }),
    remove: () => draft.id && save({ action: "remove", id: draft.id }),
  };
}
