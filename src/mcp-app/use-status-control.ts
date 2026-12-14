import { useLocalStore } from "@/hooks/use-local-store";
import { statuses, type Status } from "@/model";

export function useStatusControl(current: Status, onSave: (status: Status) => void) {
  const [{ selection }, set] = useLocalStore(() => ({ selection: "" as Status | "" }));
  const options = statuses.filter((status) => status !== current);
  return {
    selection,
    options,
    select: (value: string) => set({ selection: options.find((status) => status === value) ?? "" }),
    apply: () => selection && onSave(selection),
  };
}
