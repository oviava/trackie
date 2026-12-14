import { DashboardView } from "./dashboard-view";
import { useDashboard } from "./use-dashboard";

export function Dashboard() {
  const dashboard = useDashboard();
  return <DashboardView {...dashboard} />;
}
