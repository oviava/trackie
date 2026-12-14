import { ArrowUpRight } from "lucide-react";
import { issueKey } from "@/workflow";
import type { OverviewProps } from "./overview";

export function Resources({
  label,
  values,
  openLink,
}: {
  label: string;
  values: Array<string>;
  openLink: OverviewProps["openLink"];
}) {
  if (!values.length) return null;
  return (
    <div className="w-resources" role="group" aria-label={label}>
      <span className="w-sub">{label}</span>
      {values.map((value) => {
        if (!/^https?:\/\//i.test(value) || !URL.canParse(value))
          return (
            <span key={value} className="w-output">
              {value}
            </span>
          );
        const url = new URL(value);
        if (url.username || url.password) return <span key={value}>{url.hostname}</span>;
        const text = issueKey(value) || value;
        return (
          <a
            key={value}
            href={url.href}
            target="_blank"
            rel="noopener noreferrer"
            title={url.href}
            onClick={
              openLink
                ? (e) => {
                    e.preventDefault();
                    openLink(url.href);
                  }
                : undefined
            }
          >
            {text}
            <ArrowUpRight aria-hidden />
          </a>
        );
      })}
    </div>
  );
}
