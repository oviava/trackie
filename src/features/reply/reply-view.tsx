import { MessageSquare, Send } from "lucide-react";
import { ErrorAlert } from "@/components/error-alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { useReply } from "./use-reply";
import { ReplyDestination } from "./reply-destination";
import "./codex-reply.css";

export function ReplyView(reply: ReturnType<typeof useReply>) {
  const { item, decision, targets, open, message, sending, stale, blocked, field, error } = reply;
  if (item.removedAt || item.status === "Done") return null;
  if (!targets.length)
    return decision ? (
      <p className="w-sub w-mini">Link a local Codex thread to send a reply here.</p>
    ) : null;
  if (!decision && !open)
    return (
      <div className="w-controls">
        <Button type="button" variant="outline" onClick={reply.show}>
          <MessageSquare data-icon="inline-start" aria-hidden /> Message Codex
        </Button>
      </div>
    );
  return (
    <section className="reply" aria-label="Reply to Codex">
      <ReplyDestination {...reply} />
      {decision && !!item.progress?.options?.length && (
        <ToggleGroup
          type="multiple"
          value={[message]}
          variant="outline"
          spacing={2}
          className="w-controls"
          aria-label="Suggested replies"
          disabled={sending || stale}
        >
          {item.progress.options.map((option, i) => (
            <ToggleGroupItem key={i} value={option} onClick={() => reply.suggest(option)}>
              {option}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      <Textarea
        ref={field}
        disabled={sending}
        value={message}
        maxLength={4000}
        rows={2}
        aria-label="Message to Codex"
        placeholder="Type your reply…"
        onChange={(event) => reply.draft(event.target.value)}
      />
      <div className="reply-bottom">
        <span className="w-sub">Queues your reply and asks Codex to resume.</span>
        <div className="w-controls">
          {(!decision || message) && (
            <Button type="button" variant="outline" disabled={sending} onClick={reply.clear}>
              {decision ? "Clear" : "Cancel"}
            </Button>
          )}
          <Button type="button" variant="default" disabled={blocked} onClick={reply.send}>
            <Send data-icon="inline-start" aria-hidden />
            {sending ? "Sending…" : "Send to Codex"}
          </Button>
        </div>
      </div>
      {stale && (
        <ErrorAlert>
          This task changed. Check the latest update and destination.
          <Button type="button" variant="outline" disabled={sending} onClick={reply.keepDraft}>
            Keep draft for this update
          </Button>
        </ErrorAlert>
      )}
      {error && <ErrorAlert>{error}</ErrorAlert>}
    </section>
  );
}
