import "./editor.css";
import { EditorView } from "./editor-view";
import { useEditor, type EditorProps } from "./use-editor";

export function Editor(props: EditorProps) {
  const editor = useEditor(props);
  return <EditorView {...editor} />;
}
