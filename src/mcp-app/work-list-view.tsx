import { Undo2 } from "lucide-react";
import { ErrorAlert } from "@/components/error-alert";
import { Button } from "@/components/ui/button";
import { Overview } from "@/features/overview/overview";
import type { useWorkList } from "./use-work-list";
import { WorkActions } from "./work-actions";

export function WorkListView({
  items,
  now,
  heading,
  subtitle,
  error,
  result,
  undoButton,
  pending,
  changeStatus,
  openLink,
}: ReturnType<typeof useWorkList>) {
  const undo = result?.undo;
  return (
    <Overview
      openLink={openLink}
      items={items}
      now={now}
      heading={heading}
      subtitle={subtitle}
      feedback={
        <>
          {error && <ErrorAlert>{error}</ErrorAlert>}
          {result && (
            <div className="w-undo" role="status">
              {result.notice}
              {undo && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  ref={undoButton}
                  disabled={pending}
                  aria-label={`Undo status change for ${undo.item.title}`}
                  onClick={() => changeStatus(undo)}
                >
                  <Undo2 data-icon="inline-start" aria-hidden /> Undo
                </Button>
              )}
            </div>
          )}
        </>
      }
      renderActions={(item) => (
        <WorkActions
          item={item}
          pending={pending}
          openLink={openLink}
          changeStatus={changeStatus}
        />
      )}
    />
  );
}
