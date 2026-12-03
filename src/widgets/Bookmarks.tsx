import { closestCenter, DndContext, type DragEndEvent, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type FormEvent, useState } from "react";
import type { Bookmark, WidgetOf } from "../../shared/widgets";
import { api, errorMessage } from "../api";
import { IconPicker, LibraryIcon } from "./IconPicker";

/** Bookmark-Gruppe: Kacheln mit Favicon und Titel; im Bearbeiten-Modus anlegen/ändern/löschen. */
export function BookmarksWidget(props: {
  widget: WidgetOf<"bookmarks">;
  editing: boolean;
  /** Reihenfolge per Drag & Drop ändern (nur Bearbeiten-Modus auf grossen Bildschirmen). */
  canDrag: boolean;
  onChange: (bookmarks: Bookmark[]) => void;
}) {
  const { widget, editing } = props;
  const [form, setForm] = useState<Bookmark | "new" | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const list = widget.bookmarks;
    const from = list.findIndex((b) => b.id === active.id);
    const to = list.findIndex((b) => b.id === over.id);
    const reordered = arrayMove(list, from, to);
    props.onChange(reordered);
    try {
      await api(`/widgets/${widget.id}/bookmarks/order`, { ids: reordered.map((b) => b.id) }, "PUT");
    } catch {
      props.onChange(list);
    }
  }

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

  if (editing && props.canDrag) {
    return (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={widget.bookmarks.map((b) => b.id)} strategy={rectSortingStrategy}>
          <div className="bookmarks">
            {widget.bookmarks.map((b) => (
              <SortableBookmark key={b.id} bookmark={b} onEdit={() => setForm(b)} />
            ))}
            <AddTile onClick={() => setForm("new")} />
          </div>
        </SortableContext>
      </DndContext>
    );
  }

  return (
    <div className="bookmarks">
      {widget.bookmarks.map((b) =>
        editing ? (
          <button key={b.id} className="bookmark" onClick={() => setForm(b)} title="Edit bookmark">
            <BookmarkIcon bookmark={b} />
            <span>{b.title}</span>
          </button>
        ) : (
          <a key={b.id} className="bookmark" href={b.url} target="_blank" rel="noopener noreferrer">
            <BookmarkIcon bookmark={b} />
            <span>{b.title}</span>
          </a>
        ),
      )}
      {editing && <AddTile onClick={() => setForm("new")} />}
      {!editing && widget.bookmarks.length === 0 && (
        <p className="hint">No bookmarks yet. Click “Edit” to add some.</p>
      )}
    </div>
  );
}

function SortableBookmark({ bookmark, onEdit }: { bookmark: Bookmark; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: bookmark.id,
  });
  return (
    <button
      ref={setNodeRef}
      className={`bookmark sortable${isDragging ? " dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      title="Click to edit, drag to reorder"
      onClick={onEdit}
      {...attributes}
      {...listeners}
    >
      <BookmarkIcon bookmark={bookmark} />
      <span>{bookmark.title}</span>
    </button>
  );
}

function AddTile({ onClick }: { onClick: () => void }) {
  return (
    <button className="bookmark add" onClick={onClick}>
      <span className="favicon letter">+</span>
      <span>Add</span>
    </button>
  );
}

function BookmarkForm(props: {
  widgetId: string;
  bookmark: Bookmark | null;
  onDone: (result?: { saved?: Bookmark; deleted?: string }) => void;
}) {
  const [url, setUrl] = useState(props.bookmark?.url ?? "");
  const [title, setTitle] = useState(props.bookmark?.title ?? "");
  const [icon, setIcon] = useState(props.bookmark?.icon ?? null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fullUrl = fullUrlOf(url);
    const body = { url: fullUrl, title: title.trim() || titleFromUrl(fullUrl), icon };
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
      <fieldset>
        <legend>Icon</legend>
        <div className="icon-choice">
          {icon && <LibraryIcon id={icon} />}
          <span>{icon ? icon.split(":")[1] : "Website favicon (default)"}</span>
          {icon ? (
            <button type="button" className="link" onClick={() => setIcon(null)}>
              Use favicon
            </button>
          ) : null}
          <button type="button" className="link" onClick={() => setPicking((p) => !p)}>
            {picking ? "Close" : "Choose icon…"}
          </button>
        </div>
        {picking && (
          <IconPicker
            selected={icon}
            onSelect={(id) => {
              setIcon(id);
              setPicking(false);
            }}
          />
        )}
      </fieldset>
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

/** Gewähltes Bibliotheks-Icon (F-BM-05), sonst das Favicon der Website. */
function BookmarkIcon({ bookmark }: { bookmark: Pick<Bookmark, "url" | "title" | "icon"> }) {
  if (bookmark.icon) return <LibraryIcon id={bookmark.icon} />;
  return <Favicon key={bookmark.url} url={bookmark.url} title={bookmark.title} />;
}

/** Favicon über die eigene API; wenn keins gefunden wird, der Anfangsbuchstabe (F-BM-04). */
export function Favicon({ url, title }: { url: string; title: string }) {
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

export const fullUrlOf = (url: string) =>
  /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;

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
