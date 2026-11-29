import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

/**
 * Markdown-Darstellung einer Notiz (F-NOTE-02). Eigene Datei, damit sie erst bei Bedarf geladen wird.
 * Einzelne Zeilenumbrüche bleiben erhalten (remark-breaks); rohes HTML wird nicht gerendert.
 */
export default function NoteMarkdown({ text }: { text: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm, remarkBreaks]} components={components}>
      {text}
    </Markdown>
  );
}

/** Links wie Bookmarks in einem neuen Tab öffnen. */
const components: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};
