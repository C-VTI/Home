import { lazy, Suspense, useState } from "react";
import type { WidgetOf } from "../../shared/widgets";

// Markdown-Bibliothek erst laden, wenn eine Notiz angezeigt wird (hält den Seitenstart schlank).
const NoteMarkdown = lazy(() => import("./NoteMarkdown"));

/** Notiz in Markdown (F-NOTE-01, F-NOTE-02); im Bearbeiten-Modus ein Textfeld. */
export function NotesWidget(props: {
  widget: WidgetOf<"notes">;
  editing: boolean;
  onSave: (text: string) => Promise<void>;
}) {
  const saved = props.widget.config.text;
  const [text, setText] = useState(saved);

  if (props.editing) {
    return (
      <>
        <textarea
          className="notes-editor"
          value={text}
          rows={Math.max(4, text.split("\n").length + 1)}
          placeholder="Write something… Markdown works: **bold**, - lists, - [ ] tasks, [links](https://…)"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== saved && props.onSave(text)}
        />
        <p className="hint">Markdown supported.</p>
      </>
    );
  }

  if (!saved.trim()) return <p className="hint">Empty note. Click “Edit” to write something.</p>;
  return (
    <div className="notes">
      <Suspense fallback={<p style={{ whiteSpace: "pre-wrap" }}>{saved}</p>}>
        <NoteMarkdown text={saved} />
      </Suspense>
    </div>
  );
}
