import { Button } from "@/components/ui/button";
import { Archive, ArchiveRestore, ChevronDown, ChevronUp } from "lucide-react";
import type { OverviewProps } from "./overview";
import { since, type Task } from "./task";
import { TaskDetails } from "./task-details";

export function TaskRow({
  task,
  now,
  open,
  toggle,
  openLink,
  renderActions,
  onArchive,
  archiveBusy,
}: {
  task: Task;
  now: number;
  open: boolean;
  toggle: () => void;
  openLink: OverviewProps["openLink"];
  renderActions: OverviewProps["renderActions"];
  onArchive: OverviewProps["onArchive"];
  archiveBusy: OverviewProps["archiveBusy"];
}) {
  const { item, kind, agent, project, title, activity, next, classes, Icon, Signal } = task;
  const by = [agent, project].filter(Boolean).join("  ·  ") || "Trackie";
  const Chevron = open ? ChevronUp : ChevronDown;
  const action = item.archivedAt ? "Unarchive" : "Archive";
  const ActionIcon = item.archivedAt ? ArchiveRestore : Archive;
  return (
    <article className="w-task" id={"task-" + item.id} data-kind={kind}>
      <div className="w-summary">
        <Button
          variant="ghost"
          type="button"
          className="w-grid"
          aria-label={item.title}
          aria-expanded={open}
          aria-describedby={"state-" + item.id}
          onClick={toggle}
        >
          <span className="w-identity">
            <span className="w-symbol">
              <Icon aria-hidden />
            </span>
            <span>
              <span className="w-title">{title}</span>
              <span className="w-by">{by}</span>
            </span>
          </span>
          <span className="w-state" id={"state-" + item.id}>
            <span className="w-field">
              <Signal aria-hidden />
              <span>{activity}</span>
            </span>
            {kind === "run" && classes.length > 0 && classes.length <= 20 && (
              <span
                className="w-pips"
                aria-label={
                  classes.filter((c) => c === "past").length +
                  " of " +
                  classes.length +
                  " steps completed"
                }
              >
                {classes.map((c, i) => (
                  <i key={i} className={c} />
                ))}
              </span>
            )}
          </span>
          <span className="w-next">{next}</span>
          <time
            className="w-when"
            dateTime={item.updatedAt}
            title={new Date(item.updatedAt).toLocaleString()}
          >
            {since(item.updatedAt, now)}
          </time>
          <span className="w-exp">
            <Chevron aria-hidden />
          </span>
        </Button>
        {onArchive && kind === "done" && !item.removedAt && (
          <div className="w-grid w-shortcut">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={action + " " + item.title}
              title={action}
              disabled={archiveBusy}
              onClick={() => onArchive(item)}
            >
              <ActionIcon data-icon="inline-start" aria-hidden />
              <span>{action}</span>
            </Button>
          </div>
        )}
      </div>
      {open && (
        <TaskDetails task={task} now={now} openLink={openLink} renderActions={renderActions} />
      )}
    </article>
  );
}
