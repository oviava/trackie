import { Bot, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { OverviewProps } from "./overview";
import type { OverviewModel } from "./use-overview";

type Props = Pick<OverviewProps, "archived" | "heading" | "subtitle" | "tools"> & {
  model: OverviewModel;
};

export function OverviewHeader({ archived, heading, subtitle, tools, model }: Props) {
  return (
    <>
      <header className="w-top">
        <div className="w-heading">
          <h1 tabIndex={-1} ref={heading}>
            My work
          </h1>
          {subtitle && <span className="w-sub">{subtitle}</span>}
        </div>
        <div className="w-tools">
          <label className="w-search">
            <Search aria-hidden />
            <Input
              type="search"
              aria-label="Search tasks"
              placeholder="Search tasks"
              value={model.query}
              onChange={(event) => model.search(event.target.value)}
            />
          </label>
          <div className="w-select">
            <Bot aria-hidden />
            <NativeSelect
              aria-label="Filter by agent"
              value={model.agent}
              onChange={(event) => model.chooseAgent(event.target.value)}
            >
              <NativeSelectOption value="">All agents</NativeSelectOption>
              {model.agents.map((agent) => (
                <NativeSelectOption key={agent}>{agent}</NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {tools}
        </div>
      </header>
      {!archived && (
        <nav aria-label="Work filters">
          <ToggleGroup
            type="multiple"
            value={[model.filter]}
            orientation="horizontal"
            aria-label="Filter by status"
          >
            {model.options.map(({ key, label, count }) => (
              <ToggleGroupItem
                key={key}
                value={key}
                data-kind={key}
                onClick={() => model.chooseFilter(key)}
              >
                {label}
                <Badge className="w-count" variant="secondary">
                  {count}
                </Badge>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </nav>
      )}
    </>
  );
}
