import { ArrowUpRight } from "lucide-react";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { useReply } from "./use-reply";

type Props = Pick<
  ReturnType<typeof useReply>,
  "targets" | "target" | "destination" | "item" | "sending" | "stale" | "chooseThread"
>;

function shortThread(url: string) {
  return url.slice(16, 24) + "…" + url.slice(-6);
}

export function ReplyDestination({
  targets,
  target,
  destination,
  item,
  sending,
  stale,
  chooseThread,
}: Props) {
  return (
    <div className="reply-target">
      {targets.length > 1 ? (
        <Field
          orientation="horizontal"
          className="w-fit flex-wrap"
          data-disabled={sending || stale}
        >
          <FieldLabel htmlFor="reply-destination">Send to</FieldLabel>
          <NativeSelect
            id="reply-destination"
            value={target}
            disabled={sending || stale}
            onChange={(event) => chooseThread(event.target.value)}
          >
            <NativeSelectOption value="">Choose a thread</NativeSelectOption>
            {targets.map((url) => (
              <NativeSelectOption key={url} value={url}>
                Thread {item.threads.indexOf(url) + 1} · {shortThread(url)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      ) : (
        <span>Reply to Codex</span>
      )}
      {destination && (
        <a
          href={destination}
          title={destination}
          aria-label={
            item.threads.length > 1
              ? "Open Codex thread " + (item.threads.indexOf(destination) + 1)
              : "Open Codex thread"
          }
        >
          {targets.length > 1 ? "View selected thread" : "Thread " + shortThread(destination)}
          <ArrowUpRight aria-hidden />
        </a>
      )}
    </div>
  );
}
