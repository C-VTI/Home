import { type FormEvent, useState } from "react";
import type { Bookmark, WidgetOf } from "../../shared/widgets";
import { api, errorMessage } from "../api";

/** Bookmark-Gruppe: Kacheln mit Favicon und Titel; im Bearbeiten-Modus anlegen/ändern/löschen. */
export function BookmarksWidget(props: {
  widget: WidgetOf<"bookmarks">;
  editing: boolean;
  onChange: (bookmarks: Bookmark[]) => void;
}) {
  const { widget, editing } = props;
  const [form, setForm] = useState<Bookmark | "new" | null>(null);

  if (form) {
    return (
      <BookmarkForm
        widgetId={widget.id}
        bookmark={form === "new" ? null : form}
        onDone={(result) => {
          if (result?.deleted) props.onChange(widget.bookmarks.filter((b) => b.id !== result.deleted));
          else if (result?.saved) {
            const saved = result.saved;
            const exists = widget.bookmarks.some((b) => b.id === saved.id);
            props.onChange(
              exists
                ? widget.bookmarks.map((b) => (b.id === saved.id ? saved : b))
                : [...widget.bookmarks, saved],
            );
          }
          setForm(null);
        }}
      />
    );
  }

  return (
    <div className="bookmarks">
      {widget.bookmarks.map((b) =>
        editing ? (
          <button key={b.id} className="bookmark" onClick={() => setForm(b)} title="Edit bookmark">
            <Favicon url={b.url} title={b.title} />
            <span>{b.title}</span>
          </button>
        ) : (
          <a key={b.id} className="bookmark" href={b.url} target="_blank" rel="noopener noreferrer">
            <Favicon url={b.url} title={b.title} />
            <span>{b.title}</span>
          </a>
        ),
      )}
      {editing && (
        <button className="bookmark add" onClick={() => setForm("new")}>
          <span className="favicon letter">+</span>
          <span>Add</span>
        </button>
      )}
      {!editing && widget.bookmarks.length === 0 && (
        <p className="hint">No bookmarks yet. Click “Edit” to add some.</p>
      )}
    </div>
  );
}

function BookmarkForm(props: {
  widgetId: string;
  bookmark: Bookmark | null;
  onDone: (result?: { saved?: Bookmark; deleted?: string }) => void;
}) {
  const [url, setUrl] = useState(props.bookmark?.url ?? "");
  const [title, setTitle] = useState(props.bookmark?.title ?? "");
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fullUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    const body = { url: fullUrl, title: title.trim() || titleFromUrl(fullUrl) };
    try {
      const { bookmark } = props.bookmark
        ? await api<{ bookmark: Bookmark }>(`/widgets/bookmarks/${props.bookmark.id}`, body, "PATCH")
        : await api<{ bookmark: Bookmark }>(`/widgets/${props.widgetId}/bookmarks`, body);
      props.onDone({ saved: bookmark });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove() {
    await api(`/widgets/bookmarks/${props.bookmark!.id}`, undefined, "DELETE");
    props.onDone({ deleted: props.bookmark!.id });
  }

  return (
    <form className="bookmark-form" onSubmit={save}>
      <label>
        URL
        <input value={url} required autoFocus placeholder="example.com" onChange={(e) => setUrl(e.target.value)} />
      </label>
      <label>
        Title
        <input
          value={title}
          maxLength={100}
          placeholder="Taken from the URL if empty"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="settings-actions">
        <button>Save</button>
        <button type="button" className="link" onClick={() => props.onDone()}>
          Cancel
        </button>
        {props.bookmark && (
          <button type="button" className="link danger-link" onClick={remove}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

/** Favicon über die eigene API; wenn keins gefunden wird, der Anfangsbuchstabe (F-BM-04). */
function Favicon({ url, title }: { url: string; title: string }) {
  const [failed, setFailed] = useState(false);
  const host = hostOf(url);
  if (failed || !host) return <span className="favicon letter">{title.charAt(0).toUpperCase()}</span>;
  return (
    <img
      className="favicon"
      src={`/api/favicon?domain=${encodeURIComponent(host)}`}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/** "https://www.srf.ch/news" → "Srf" */
function titleFromUrl(url: string) {
  const name = (hostOf(url) ?? url).replace(/^www\./, "").split(".")[0] ?? url;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
