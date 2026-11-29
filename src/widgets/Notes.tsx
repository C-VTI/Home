import { useState } from "react";
import type { WidgetOf } from "../../shared/widgets";

/** Notiz als Plaintext; URLs werden klickbar (F-NOTE-01). Im Bearbeiten-Modus ein Textfeld. */
export function NotesWidget(props: {
  widget: WidgetOf<"notes">;
  editing: boolean;
  onSave: (text: string) => Promise<void>;
}) {
  const saved = props.widget.config.text;
  const [text, setText] = useState(saved);

  if (props.editing) {
    return (
      <textarea
        className="notes-editor"
        value={text}
        rows={Math.max(4, text.split("\n").length + 1)}
        placeholder="Write something…"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== saved && props.onSave(text)}
      />
    );
  }

  if (!saved.trim()) return <p className="hint">Empty note. Click “Edit” to write something.</p>;
  return <div className="notes">{linkify(saved)}</div>;
}

function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer">
        {part}
      </a>
    ) : (
      part
    ),
  );
}
