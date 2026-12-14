import type { ReactNode, Ref } from "react";
import type { Item } from "@/model";
import { useOverview } from "./use-overview";
import { OverviewView } from "./overview-view";
import "./overview.css";

export type OverviewProps = {
  items: Array<Item> | null;
  now: number;
  tools?: ReactNode;
  archived?: boolean;
  onArchive?: (item: Item) => void;
  archiveBusy?: boolean;
  subtitle?: string;
  feedback?: ReactNode;
  heading?: Ref<HTMLHeadingElement>;
  openLink?: (url: string) => void;
  renderActions: (item: Item) => ReactNode;
  empty?: string;
  initialTask?: string;
};

export function Overview(props: OverviewProps) {
  const model = useOverview(props.items, props.now, props.initialTask);
  return <OverviewView {...props} model={model} />;
}
