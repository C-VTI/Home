import { lazy, Suspense, useState } from "react";
import type { WidgetOf } from "../../shared/widgets";

// Markdown-Bibliothek erst laden, wenn eine Notiz angezeigt wird (hält den Seitenstart schlank).
const NoteMarkdown = lazy(() => import("./NoteMarkdown"));

const tips: [syntax: string, result: string][] = [
  ["# Title  ## Subtitle", "Headings"],
  ["**bold**  *italic*", "Emphasis"],
  ["- item", "List"],
  ["1. item", "Numbered list"],
  ["- [ ] todo  - [x] done", "Checklist"],
  ["[text](https://…)", "Link (plain URLs work too)"],
  ["`code`", "Inline code"],
  ["> quote", "Quote"],
  ["---", "Divider"],
  ["| a | b |\n|---|---|\n| 1 | 2 |", "Table"],
];

/** "Markdown supported" – Klick öffnet ein Popup mit den wichtigsten Befehlen. */
export function MarkdownHelp() {
  const [open, setOpen] = useState(false);
  return (
    <div className="md-help">
      <button
        type="button"
        className="link"
        aria-expanded={open}
        // mousedown verhindern, damit das Textfeld den Fokus behält
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
      >
        Markdown supported {open ? "▴" : "▾"}
      </button>
      {open && (
        <table className="md-tips">
          <tbody>
            {tips.map(([syntax, result]) => (
              <tr key={result}>
                <td>
                  <code>{syntax}</code>
                </td>
                <td>{result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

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
        <MarkdownHelp />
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
