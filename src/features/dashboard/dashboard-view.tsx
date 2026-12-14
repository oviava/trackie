import { Overview } from "../overview/overview";
import { TaskActions } from "../editor/task-actions";
import { DashboardFeedback } from "./dashboard-feedback";
import { DashboardTools } from "./dashboard-tools";
import type { DashboardModel } from "./use-dashboard";

const views = {
  all: { subtitle: undefined, empty: "No work here yet. Add an item or ask Codex to track it." },
  archived: { subtitle: "Archived", empty: "No archived work." },
  removed: { subtitle: "Removed", empty: "No removed work." },
};

export function DashboardView(model: DashboardModel) {
  const { view, items, now, initialTask, busy, save, notify } = model;
  return (
    <div className="dashboard">
      <Overview
        key={view}
        now={now}
        items={items}
        initialTask={initialTask}
        {...views[view]}
        archived={view === "archived"}
        archiveBusy={busy}
        onArchive={model.toggleArchive}
        tools={<DashboardTools {...model} />}
        feedback={<DashboardFeedback {...model} />}
        renderActions={(item) => (
          <TaskActions
            item={item}
            busy={busy}
            save={save}
            notify={notify}
            initiallyOpen={initialTask === item.id}
          />
        )}
      />
    </div>
  );
}
