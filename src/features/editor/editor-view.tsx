import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { statuses } from "@/model";
import type { useEditor } from "./use-editor";

export function EditorView({
  draft,
  setTitle,
  setStatus,
  setNextAction,
  setThread,
  formId,
  submit,
  busy,
  close,
  remove,
}: ReturnType<typeof useEditor>) {
  return (
    <form className={cn("w-editor", !draft.id && "w-new")} onSubmit={submit}>
      <FieldGroup className="w-editfields">
        <Field>
          <FieldLabel htmlFor={formId + "-title"}>Title</FieldLabel>
          <Input
            id={formId + "-title"}
            required
            name="title"
            value={draft.title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={formId + "-status"}>Status</FieldLabel>
          <NativeSelect
            id={formId + "-status"}
            name="status"
            value={draft.status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {statuses.map((status) => (
              <NativeSelectOption key={status}>{status}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={formId + "-next"}>
            {draft.hasWorkflow ? "Next action (from workflow)" : "Next action"}
          </FieldLabel>
          <Input
            id={formId + "-next"}
            name="nextAction"
            readOnly={draft.hasWorkflow}
            maxLength={500}
            value={draft.nextAction}
            onChange={(event) => setNextAction(event.target.value)}
          />
        </Field>
      </FieldGroup>
      {!draft.id && (
        <Field>
          <FieldLabel htmlFor={formId + "-thread"}>Codex link (optional)</FieldLabel>
          <Input
            id={formId + "-thread"}
            name="thread"
            value={draft.thread}
            onChange={(event) => setThread(event.target.value)}
            maxLength={2048}
            placeholder="codex://threads/…"
          />
        </Field>
      )}
      <div className="w-controls">
        <Button type="submit" variant="default" disabled={busy}>
          {draft.id ? "Save changes" : "Save item"}
        </Button>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        {draft.id && (
          <Button
            type="button"
            variant="outline"
            className="w-remove"
            disabled={busy}
            onClick={remove}
          >
            Remove from list
          </Button>
        )}
      </div>
    </form>
  );
}
