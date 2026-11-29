import { useEffect, useState } from "react";
import type { Bookmark, Widget, WidgetPatch, WidgetType } from "../../shared/widgets";
import { api } from "../api";
import { BookmarksWidget } from "../widgets/Bookmarks";
import { NewsWidget } from "../widgets/News";
import { NotesWidget } from "../widgets/Notes";
import { SearchWidget } from "../widgets/Search";
import { WeatherWidget } from "../widgets/Weather";
import { WidgetFrame } from "./WidgetFrame";

export type WidgetActions = {
  update: (id: string, patch: WidgetPatch) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setBookmarks: (id: string, bookmarks: Bookmark[]) => void;
};

const addable: { type: WidgetType; label: string }[] = [
  { type: "bookmarks", label: "Bookmarks" },
  { type: "notes", label: "Notes" },
  { type: "search", label: "Search" },
  { type: "weather", label: "Weather" },
  { type: "news", label: "News" },
];

export function Page({ editing }: { editing: boolean }) {
  const [widgets, setWidgets] = useState<Widget[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const columns = useColumns();
  useSearchShortcut();

  useEffect(() => {
    api<{ widgets: Widget[] }>("/widgets")
      .then((r) => setWidgets(r.widgets))
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!editing) setSettingsFor(null);
  }, [editing]);

  const actions: WidgetActions = {
    async update(id, patch) {
      const { widget } = await api<{ widget: Widget }>(`/widgets/${id}`, patch, "PATCH");
      setWidgets((ws) =>
        ws!.map((w) => (w.id === id ? ({ ...widget, bookmarks: w.bookmarks } as Widget) : w)),
      );
    },
    async remove(id) {
      await api(`/widgets/${id}`, undefined, "DELETE");
      setWidgets((ws) => ws!.filter((w) => w.id !== id));
    },
    setBookmarks(id, bookmarks) {
      setWidgets((ws) => ws!.map((w) => (w.id === id ? ({ ...w, bookmarks } as Widget) : w)));
    },
  };

  async function add(type: WidgetType) {
    const { widget } = await api<{ widget: Widget }>("/widgets", { type });
    setWidgets((ws) => [...ws!, widget]);
    if (type !== "bookmarks" && type !== "notes") setSettingsFor(widget.id);
  }

  if (failed) return <p className="empty">Could not load your page. Please reload.</p>;
  if (!widgets) return null;

  // Reihenfolge zeilenweise auf die Spalten verteilen: 1 2 3 / 4 5 6 / …
  const cols: Widget[][] = Array.from({ length: columns }, () => []);
  widgets.forEach((w, i) => cols[i % columns]!.push(w));

  return (
    <>
      {editing && (
        <div className="add-bar">
          <span>Add widget:</span>
          {addable.map((a) => (
            <button key={a.type} className="chip" onClick={() => add(a.type)}>
              + {a.label}
            </button>
          ))}
        </div>
      )}
      {widgets.length === 0 && !editing && (
        <p className="empty">Your page is empty. Click “Edit” to add widgets.</p>
      )}
      <div className="columns" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {cols.map((col, i) => (
          <div className="column" key={i}>
            {col.map((w) => (
              <WidgetFrame
                key={w.id}
                widget={w}
                editing={editing}
                settingsOpen={settingsFor === w.id}
                onToggleSettings={() => setSettingsFor((s) => (s === w.id ? null : w.id))}
                actions={actions}
              >
                {renderWidget(w, editing, actions)}
              </WidgetFrame>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function renderWidget(w: Widget, editing: boolean, actions: WidgetActions) {
  switch (w.type) {
    case "bookmarks":
      return (
        <BookmarksWidget
          widget={w}
          editing={editing}
          onChange={(b) => actions.setBookmarks(w.id, b)}
        />
      );
    case "notes":
      return (
        <NotesWidget
          widget={w}
          editing={editing}
          onSave={(text) => actions.update(w.id, { config: { text } })}
        />
      );
    case "search":
      return <SearchWidget widget={w} />;
    case "weather":
      return <WeatherWidget widget={w} />;
    case "news":
      return <NewsWidget widget={w} />;
  }
}

/** Spaltenzahl nach Bildschirmbreite (F-WID-05). */
function columnsFor(width: number) {
  if (width < 700) return 1;
  if (width < 1100) return 2;
  if (width < 1500) return 3;
  return 4;
}

function useColumns() {
  const [columns, setColumns] = useState(() => columnsFor(window.innerWidth));
  useEffect(() => {
    const onResize = () => setColumns(columnsFor(window.innerWidth));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return columns;
}

/** Taste "/" setzt den Cursor ins (erste) Suchfeld (F-SRCH-02). */
function useSearchShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== "/" || target.closest("input, textarea, select, [contenteditable]")) return;
      const input = document.querySelector<HTMLInputElement>("input[data-search]");
      if (input) {
        e.preventDefault();
        input.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
