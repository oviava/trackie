import { Check, ChevronDown, ChevronUp, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useTaskDetails } from "./use-task-details";
import type { Task } from "./task";

type Props = { task: Task } & ReturnType<typeof useTaskDetails>["trail"];

export function Trail({ task, full, toggle, planned, compact, first, last }: Props) {
  const { steps, classes, Signal, current, upcoming } = task;
  if (!steps.length) return null;
  const Chevron = full ? ChevronUp : ChevronDown;
  const action = full ? "Show fewer steps" : "Show all steps";
  return (
    <div className="w-plan" role="group" aria-label="Workflow">
      <div className="w-planlabel">
        <span>Workflow</span>
        <span>
          {classes.filter((c) => c === "past").length} completed
          {planned > 0 && ` · ${planned} ${current < 0 ? "unchecked" : "planned"}`}
        </span>
        {compact && (
          <Button
            variant="ghost"
            size="icon-xs"
            type="button"
            aria-label={action}
            title={action}
            aria-expanded={full}
            onClick={toggle}
          >
            <Chevron aria-hidden />
          </Button>
        )}
      </div>
      <ol className="w-trail">
        {steps.map((step, i) => {
          if (i < first || i >= last) return null;
          const done = classes[i] === "past",
            active = classes[i] === "present";
          const Icon = done ? Check : active ? Signal : Circle;
          return (
            <li
              key={step}
              className={
                done ? "w-past" : active ? "w-current" : i === upcoming ? "w-upcoming" : ""
              }
              aria-current={active ? "step" : undefined}
            >
              <Icon
                aria-label={
                  done ? "Completed" : active ? "Current" : current < 0 ? "Unchecked" : "Planned"
                }
              />
              <span className="w-step">{step}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
