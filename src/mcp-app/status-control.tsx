import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useStatusControl } from "./use-status-control";
import type { Status } from "@/model";
import type { WorkRow } from "./contract";

type Props = { item: WorkRow; pending: boolean; onSave: (status: Status) => void };

export function StatusControl({ item, pending, onSave }: Props) {
  const { selection, options, select, apply } = useStatusControl(item.status, onSave);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <NativeSelect
        aria-label={`New status for ${item.title}`}
        value={selection}
        disabled={pending}
        onChange={(event) => select(event.target.value)}
      >
        <NativeSelectOption value="">Set status</NativeSelectOption>
        {options.map((status) => (
          <NativeSelectOption key={status}>{status}</NativeSelectOption>
        ))}
      </NativeSelect>
      <Button
        type="button"
        variant="outline"
        onClick={apply}
        disabled={pending || !selection}
        aria-label={`Apply status for ${item.title}`}
      >
        Apply
      </Button>
    </div>
  );
}
