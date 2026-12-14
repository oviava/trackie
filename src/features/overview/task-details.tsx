import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTaskDetails } from "./use-task-details";
import type { OverviewProps } from "./overview";
import { Resources } from "./resources";
import { since, type Task } from "./task";
import { Trail } from "./trail";

type Props = Pick<OverviewProps, "now" | "openLink" | "renderActions"> & { task: Task };
export function TaskDetails({ task, now, openLink, renderActions }: Props) {
  const { item, history, outputs, details, copy, log, toggleHistory, trail } = useTaskDetails(task);
  return (
    <section className="w-detail" aria-label={"Details for " + item.title}>
      <div className="w-content">
        {(copy.length > 0 || details.length > 0 || !!history?.length) && (
          <div className="w-detailhead">
            <div className="w-copy">
              {details.length > 0 && (
                <dl className="w-facts">
                  {details.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {copy.map((s) => (
                <p key={s}>{s}</p>
              ))}
            </div>
            {!!history?.length && (
              <Button
                variant="ghost"
                type="button"
                className="w-logtoggle"
                aria-expanded={log}
                onClick={toggleHistory}
              >
                <History data-icon="inline-start" aria-hidden />
                {log ? "Hide history" : "History"}
              </Button>
            )}
          </div>
        )}
        {log && (
          <div className="w-events">
            {history?.map((h) => (
              <div key={h.at} className="w-event">
                <span title={new Date(h.at).toLocaleString()}>{since(h.at, now)}</span>
                <div>
                  {[h.status, h.now, h.note].filter(Boolean).join(" · ")}
                  {h.next && <div className="w-sub">Next · {h.next}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
        <Resources label="Outputs" values={outputs} openLink={openLink} />
        {renderActions(item)}
      </div>
      <Trail task={task} {...trail} />
    </section>
  );
}
