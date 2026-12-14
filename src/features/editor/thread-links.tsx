import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { useActions } from "./use-actions";

type Props = Pick<ReturnType<typeof useActions>, "thread" | "setThread" | "link" | "unlink"> & {
  threads: Array<string>;
  busy: boolean;
};

export function ThreadLinks({ threads, busy, thread, setThread, link, unlink }: Props) {
  return (
    <form
      className="w-editor"
      onSubmit={(event) => {
        event.preventDefault();
        link();
      }}
    >
      {threads.map((url, i) => (
        <div className="w-controls" key={url}>
          Thread {i + 1} · {url}
          <Button type="button" variant="outline" disabled={busy} onClick={() => unlink(url)}>
            Unlink
          </Button>
        </div>
      ))}
      <Field>
        <FieldLabel htmlFor="thread-link">Codex thread link</FieldLabel>
        <Input
          id="thread-link"
          maxLength={2048}
          required
          value={thread}
          onChange={(event) => setThread(event.target.value)}
          placeholder="Paste a Codex link"
        />
      </Field>
      <div className="w-controls">
        <Button type="submit" variant="default" disabled={busy}>
          Link thread
        </Button>
      </div>
    </form>
  );
}
