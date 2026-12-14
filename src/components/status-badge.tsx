import { Bookmark, CheckCircle2, CircleAlert, Eye, Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Status } from "../model";

const visuals = {
  "Needs input": [CircleAlert, "bg-orange-100 text-orange-900"],
  Review: [Eye, "bg-violet-100 text-violet-900"],
  "In progress": [Play, "bg-blue-100 text-blue-900"],
  Waiting: [Pause, "bg-amber-100 text-amber-900"],
  Saved: [Bookmark, "bg-slate-100 text-slate-800"],
  Done: [CheckCircle2, "bg-emerald-100 text-emerald-900"],
} as const;

export function StatusBadge({ status }: { status: Status }) {
  const [Icon, colors] = visuals[status];
  return (
    <Badge variant="secondary" className={`gap-1.5 rounded-md px-2 py-1 font-medium ${colors}`}>
      <Icon aria-hidden="true" />
      {status}
    </Badge>
  );
}
