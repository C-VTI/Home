import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  type UniqueIdentifier,
  useDndMonitor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { type HTMLAttributes, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Bookmark, Widget, WidgetPatch, WidgetType } from "../../shared/widgets";
import { api, errorMessage } from "../api";
import { BookmarksWidget } from "../widgets/Bookmarks";
import { BirthdaysWidget } from "../widgets/Birthdays";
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
  { type: "birthdays", label: "Birthdays" },
];

/** Zuletzt geladene Widgets pro Seite: Beim Zurückwechseln erscheint die Seite sofort. */
const cache = new Map<string, Widget[]>();

/** Ablageziel "Tab einer Seite" (Widget dorthin verschieben); Präfix trennt es von den Widget-IDs. */
export const pageDropId = (pageId: string) => `page:${pageId}`;
const droppedOnPage = (id: UniqueIdentifier) =>
  String(id).startsWith("page:") ? String(id).slice("page:".length) : null;

/** Tabs zählen nur, wenn der Mauszeiger darauf steht; sonst wie bisher die grösste Überlappung mit einem Widget. */
const collisionDetection: CollisionDetection = (args) => {
  const isTab = (c: { id: UniqueIdentifier }) => droppedOnPage(c.id) !== null;
  const onTab = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter(isTab),
  });
  if (onTab.length) return onTab;
  return rectIntersection({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => !isTab(c)),
  });
};

/**
 * Drag & Drop für Widgets über Seiten-Tabs und Seite hinweg: Ablegen auf einem Widget setzt es an dessen Stelle,
 * Ablegen auf dem Tab einer anderen Seite verschiebt es ans Ende dieser Seite.
 */
export function WidgetDnd(props: { children: ReactNode }) {
  // Kleine Mindestbewegung, damit Klicks (z. B. auf ⚙) kein Ziehen auslösen.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  return (
    <DndContext sensors={sensors} collisionDetection={collisionDetection}>
      {props.children}
    </DndContext>
  );
}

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
  useSearchShortcut();
  useDndMonitor({
    onDragStart: (e) => setDragging(String(e.active.id)),
    onDragCancel: () => setDragging(null),
    onDragEnd,
  });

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
    const targetPage = droppedOnPage(over.id);
    if (targetPage) return moveToPage(String(active.id), targetPage);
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

  async function moveToPage(id: string, targetPage: string) {
    if (!widgets || targetPage === pageId) return;
    const moved = widgets.find((w) => w.id === id);
    if (!moved) return;
    setWidgets(widgets.filter((w) => w.id !== id));
    try {
      const { widget } = await api<{ widget: Widget }>(`/widgets/${id}/move`, {
        pageId: targetPage,
      });
      // Bookmarks wandern mit; die Antwort enthält sie nicht, darum das bisherige Widget weiterverwenden.
      const target = cache.get(targetPage);
      if (target) cache.set(targetPage, [...target, { ...moved, position: widget.position }]);
    } catch (err) {
      setWidgets(widgets);
      alert(errorMessage(err));
    }
  }

  async function add(type: WidgetType) {
    const { widget } = await api<{ widget: Widget }>("/widgets", {
      type,
      pageId,
    });
    setWidgets((ws) => [...ws!, widget]);
    // Bookmarks, Notizen und Tasks funktionieren ohne Einstellungen
    if (type === "search" || type === "weather" || type === "news" || type === "calendar" || type === "birthdays")
      setSettingsFor(widget.id);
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
      {headerSearch?.type === "search" && createPortal(<SearchWidget widget={headerSearch} />, headerSlot!)}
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
        {dragging && <div className="drag-preview">{widgets.find((w) => w.id === dragging)?.title}</div>}
      </DragOverlay>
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
          ? ({
              ...drag.attributes,
              ...drag.listeners,
            } as HTMLAttributes<HTMLElement>)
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
    case "birthdays":
      return <BirthdaysWidget widget={w} />;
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
