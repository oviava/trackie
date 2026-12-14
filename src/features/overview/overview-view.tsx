import { ChevronDown, ChevronUp, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import type { OverviewProps } from "./overview";
import type { OverviewModel } from "./use-overview";
import { OverviewHeader } from "./overview-header";
import { TaskRow } from "./task-row";
import type { Task } from "./task";

export function OverviewView({
  items,
  archived,
  onArchive,
  archiveBusy,
  tools,
  subtitle,
  feedback,
  heading,
  openLink,
  renderActions,
  empty,
  now,
  model,
}: OverviewProps & { model: OverviewModel }) {
  const { filter, current, done, today, expanded, filtered, selected } = model;
  const render = (task: Task) => (
    <TaskRow
      key={task.item.id}
      task={task}
      now={now}
      open={selected === task.item.id}
      toggle={() => model.toggleTask(task.item.id)}
      openLink={openLink}
      renderActions={renderActions}
      onArchive={onArchive}
      archiveBusy={archiveBusy}
    />
  );
  return (
    <main id="workview" aria-label="Work overview">
      <OverviewHeader
        archived={archived}
        heading={heading}
        subtitle={subtitle}
        tools={tools}
        model={model}
      />
      {feedback}
      <section aria-label="Work list">
        {model.hasResults ? (
          <>
            <div className="w-grid w-head" aria-hidden="true">
              <span>Task</span>
              <span>Now</span>
              <span className="w-next">Up next</span>
              <span className="w-when">Updated</span>
              <span />
            </div>
            {current.map(render)}
            {archived && done.map(render)}
            {!archived && filter === "all" && done.length > 0 && (
              <>
                <Button
                  variant="ghost"
                  type="button"
                  className="w-bottom"
                  aria-expanded={expanded}
                  onClick={model.toggleFinished}
                >
                  <span className="w-finish">
                    <CircleCheck aria-hidden />
                    Done · {done.length}
                    {today ? " today" : ""}
                  </span>
                  <span className="w-exp">
                    {expanded ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
                  </span>
                </Button>
                {expanded && done.map(render)}
              </>
            )}
          </>
        ) : (
          <Empty className="w-empty">
            <EmptyDescription>
              {!items ? "Loading work…" : filtered || !empty ? "No matching work." : empty}
            </EmptyDescription>
            {filtered && (
              <Button type="button" variant="outline" className="w-clear" onClick={model.clear}>
                Show all tasks
              </Button>
            )}
          </Empty>
        )}
      </section>
    </main>
  );
}
