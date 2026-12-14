import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/error-alert";
import type { Receipt } from "@/model";
import { Editor } from "../editor/editor";
import type { DashboardModel } from "./use-dashboard";

const verbs: Record<string, string> = {
  add: "Added",
  update: "Updated",
  archive: "Archived",
  unarchive: "Unarchived",
  remove: "Removed",
  restore: "Restored",
  link: "Linked thread to",
  unlink: "Unlinked thread from",
};

function describeReceipt(receipt: Receipt) {
  const action = receipt.changed ? (verbs[receipt.action] ?? "Saved") : "Already recorded";
  return action + " " + receipt.item.title;
}

type Props = Pick<
  DashboardModel,
  | "error"
  | "notice"
  | "adding"
  | "save"
  | "busy"
  | "closeEditor"
  | "receipt"
  | "dismiss"
  | "toggleArchive"
>;
export function DashboardFeedback({
  error,
  notice,
  adding,
  save,
  busy,
  closeEditor,
  receipt,
  dismiss,
  toggleArchive,
}: Props) {
  return (
    <>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {adding && <Editor save={save} busy={busy} close={closeEditor} />}
      {(notice || receipt) && (
        <div className="w-undo" role="status">
          <span>{receipt ? describeReceipt(receipt) : notice}</span>
          {receipt?.changed && (receipt.action === "remove" || receipt.action === "archive") && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={busy}
              onClick={() =>
                receipt.action === "archive"
                  ? toggleArchive(receipt.item)
                  : save({ action: "restore", id: receipt.item.id })
              }
            >
              Undo
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss"
            onClick={dismiss}
          >
            <X />
          </Button>
        </div>
      )}
    </>
  );
}
