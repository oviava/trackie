import { createFileRoute } from "@tanstack/react-router";
import { QueryProvider } from "@/components/query-provider";
import { Dashboard } from "@/features/dashboard/dashboard";

export const Route = createFileRoute("/")({
  component: () => (
    <QueryProvider>
      <Dashboard />
    </QueryProvider>
  ),
});
