import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Item } from "@/model";
import type { Save } from "../dashboard/items";
import { ReplyView } from "../reply/reply-view";
import { useReply } from "../reply/use-reply";
import { Editor } from "./editor";
import { ThreadLinks } from "./thread-links";
import { useActions } from "./use-actions";

type Props = {
  busy: boolean;
  save: Save;
  notify: (message: string) => void;
  item: Item;
  initiallyOpen: boolean;
};

export function TaskActions({ item, busy, save, notify, initiallyOpen }: Props) {
  const actions = useActions(item, save);
  const reply = useReply(item, initiallyOpen, notify);
  if (item.removedAt)
    return (
      <div className="w-controls">
        <Button variant="default" disabled={busy} onClick={actions.restore}>
          Restore item
        </Button>
      </div>
    );
  return (
    <>
      <ReplyView {...reply} />
      <div className="w-controls w-tasktools">
        {item.threads.map((url, i) =>
          url === reply.destination ? null : (
            <div className="w-inline" key={url}>
              <a href={url}>
                Open Codex thread{item.threads.length > 1 ? " " + (i + 1) : ""}
                <ArrowUpRight aria-hidden />
              </a>
            </div>
          ),
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={() => actions.toggle("edit")}
          aria-expanded={actions.panel === "edit"}
        >
          Edit task
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => actions.toggle("links")}
          aria-expanded={actions.panel === "links"}
        >
          {item.threads.length ? "Manage links" : "Link thread"}
        </Button>
      </div>
      {actions.panel === "edit" && (
        <Editor item={item} save={save} busy={busy} close={actions.close} />
      )}
      {actions.panel === "links" && <ThreadLinks threads={item.threads} busy={busy} {...actions} />}
    </>
  );
}
