import { Archive, ArrowLeft, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardModel } from "./use-dashboard";

type Props = Pick<DashboardModel, "view" | "adding" | "busy" | "toggleAdding" | "showView">;

export function DashboardTools({ view, adding, busy, toggleAdding, showView }: Props) {
  const main = view === "all";
  const label = !main ? "Back to my work" : "Removed";
  return (
    <>
      {main && (
        <>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="w-icon-btn"
            title="Add work"
            aria-label="Add work"
            aria-expanded={adding}
            onClick={toggleAdding}
          >
            {adding ? <X /> : <Plus />}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="w-icon-btn"
            disabled={busy}
            title="Archived"
            aria-label="Archived"
            onClick={() => showView("archived")}
          >
            <Archive />
          </Button>
        </>
      )}
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="w-icon-btn"
        disabled={busy}
        title={label}
        aria-label={label}
        onClick={() => showView(main ? "removed" : "all")}
      >
        {main ? <Trash2 /> : <ArrowLeft />}
      </Button>
    </>
  );
}
