import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { type HTMLAttributes, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Bookmark, Widget, WidgetPatch, WidgetType } from "../../shared/widgets";
import { api } from "../api";
import { BookmarksWidget } from "../widgets/Bookmarks";
import { CalendarWidget } from "../widgets/Calendar";
import { NewsWidget } from "../widgets/News";
import { NotesWidget } from "../widgets/Notes";
import { SearchWidget } from "../widgets/Search";
import { TasksWidget } from "../widgets/Tasks";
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
  { type: "calendar", label: "Calendar" },
  { type: "tasks", label: "Tasks" },
];

/** Zuletzt geladene Widgets pro Seite: Beim Zurückwechseln erscheint die Seite sofort. */
const cache = new Map<string, Widget[]>();

export function Page(props: {
  pageId: string;
  editing: boolean;
  /** Platz in der Kopfzeile für eine Suche mit "inHeader". */
  headerSlot: HTMLElement | null;
}) {
  const { pageId, editing, headerSlot } = props;
  const [widgets, setWidgets] = useState<Widget[] | null>(() => cache.get(pageId) ?? null);
  const [failed, setFailed] = useState(false);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const columns = useColumns();
  // Layout nur auf grösseren Bildschirmen verschiebbar, nicht auf dem iPhone (F-WID-03).
  const canDrag = editing && columns > 1;
  // Kleine Mindestbewegung, damit Klicks (z. B. auf ⚙) kein Ziehen auslösen.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  useSearchShortcut();

  useEffect(() => {
    api<{ widgets: Widget[] }>(`/widgets?page=${encodeURIComponent(pageId)}`)
      .then((r) => setWidgets(r.widgets))
      .catch(() => cache.has(pageId) || setFailed(true));
  }, [pageId]);

  useEffect(() => {
    if (widgets) cache.set(pageId, widgets);
  }, [pageId, widgets]);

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

  async function onDragEnd({ active, over }: DragEndEvent) {
    setDragging(null);
    if (!widgets || !over || active.id === over.id) return;
    const from = widgets.findIndex((w) => w.id === active.id);
    const to = widgets.findIndex((w) => w.id === over.id);
    const reordered = arrayMove(widgets, from, to);
    setWidgets(reordered);
    try {
      await api("/widgets/order", { ids: reordered.map((w) => w.id) }, "PUT");
    } catch {
      setWidgets(widgets); // Reihenfolge zurücksetzen, wenn das Speichern fehlschlägt
    }
  }

  async function add(type: WidgetType) {
    const { widget } = await api<{ widget: Widget }>("/widgets", { type, pageId });
    setWidgets((ws) => [...ws!, widget]);
    // Bookmarks, Notizen und Tasks funktionieren ohne Einstellungen
    if (type === "search" || type === "weather" || type === "news" || type === "calendar") setSettingsFor(widget.id);
  }

  if (failed) return <p className="empty">Could not load your page. Please reload.</p>;
  if (!widgets) return null;

  // Eine Suche mit "inHeader" wandert ab 3 Spalten in die Kopfzeile – nicht beim Bearbeiten,
  // damit man sie dort weiterhin einstellen und verschieben kann.
  const headerSearch =
    headerSlot && !editing && columns >= 3
      ? widgets.find((w) => w.type === "search" && w.config.inHeader)
      : undefined;
  const gridWidgets = widgets.filter((w) => w !== headerSearch);

  // Reihenfolge zeilenweise auf die Spalten verteilen: 1 2 3 / 4 5 6 / …
  const cols: Widget[][] = Array.from({ length: columns }, () => []);
  gridWidgets.forEach((w, i) => cols[i % columns]!.push(w));

  return (
    <>
      {headerSearch?.type === "search" &&
        createPortal(<SearchWidget widget={headerSearch} />, headerSlot!)}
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
        <p className="empty">This page is empty. Click “Edit” to add widgets.</p>
      )}
      <DndContext
        sensors={sensors}
        onDragStart={(e) => setDragging(String(e.active.id))}
        onDragCancel={() => setDragging(null)}
        onDragEnd={onDragEnd}
      >
        <div className="columns" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {cols.map((col, i) => (
            <div className="column" key={i}>
              {col.map((w) => (
                <DragSlot key={w.id} id={w.id} enabled={canDrag}>
                  {(handle) => (
                    <WidgetFrame
                      widget={w}
                      editing={editing}
                      dragHandle={handle}
                      settingsOpen={settingsFor === w.id}
                      onToggleSettings={() => setSettingsFor((s) => (s === w.id ? null : w.id))}
                      actions={actions}
                    >
                      {renderWidget(w, editing, canDrag, actions)}
                    </WidgetFrame>
                  )}
                </DragSlot>
              ))}
            </div>
          ))}
        </div>
        <DragOverlay>
          {dragging && (
            <div className="drag-preview">{widgets.find((w) => w.id === dragging)?.title}</div>
          )}
        </DragOverlay>
      </DndContext>
    </>
  );
}

/** Ein Widget ist zugleich ziehbar und Ablageziel: Ablegen auf ein Widget setzt es an dessen Stelle. */
function DragSlot(props: {
  id: string;
  enabled: boolean;
  children: (handle: HTMLAttributes<HTMLElement> | undefined) => ReactNode;
}) {
  const drag = useDraggable({ id: props.id, disabled: !props.enabled });
  const drop = useDroppable({ id: props.id, disabled: !props.enabled });
  const className = [
    "drag-slot",
    drag.isDragging && "dragging",
    drop.isOver && !drag.isDragging && "drop-target",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={className}
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
    >
      {props.children(
        props.enabled
          ? ({ ...drag.attributes, ...drag.listeners } as HTMLAttributes<HTMLElement>)
          : undefined,
      )}
    </div>
  );
}

function renderWidget(w: Widget, editing: boolean, canDrag: boolean, actions: WidgetActions) {
  switch (w.type) {
    case "bookmarks":
      return (
        <BookmarksWidget
          widget={w}
          editing={editing}
          canDrag={canDrag}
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
    case "calendar":
      return <CalendarWidget widget={w} />;
    case "tasks":
      return <TasksWidget widget={w} editing={editing} />;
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
