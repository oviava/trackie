import { createRoot } from "react-dom/client";
import { QueryProvider } from "@/components/query-provider";
import { useWorkList } from "./use-work-list";
import { WorkListView } from "./work-list-view";
import "./work-list.css";

function WorkList() {
  const list = useWorkList();
  return <WorkListView {...list} />;
}

createRoot(document.getElementById("root")!).render(
  <QueryProvider>
    <WorkList />
  </QueryProvider>,
);
