import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localThread } from "@/model";
import type { WorkRow } from "./contract";
import type { useWorkList } from "./use-work-list";
import { StatusControl } from "./status-control";

type Props = Pick<ReturnType<typeof useWorkList>, "pending" | "openLink" | "changeStatus"> & {
  item: WorkRow;
};

export function WorkActions({ item, pending, openLink, changeStatus }: Props) {
  return (
    <div className="w-controls">
      {item.status !== "Done" && item.threads.some((t) => localThread.safeParse(t).success) && (
        <Button
          type="button"
          variant="default"
          onClick={() => openLink("http://127.0.0.1:4317/?reply=" + encodeURIComponent(item.id))}
        >
          Reply in Trackie <ArrowUpRight data-icon="inline-end" aria-hidden />
        </Button>
      )}
      {item.threads.map((url, i) => (
        <Button
          type="button"
          variant="link"
          className="w-link"
          key={url}
          aria-label={`Open thread ${i + 1} for ${item.title}`}
          onClick={() => openLink(url)}
        >
          Open Codex thread{item.threads.length > 1 ? " " + (i + 1) : ""}
          <ArrowUpRight data-icon="inline-end" aria-hidden />
        </Button>
      ))}
      <StatusControl
        key={item.updatedAt}
        item={item}
        pending={pending}
        onSave={(status) => changeStatus({ item, status })}
      />
    </div>
  );
}
