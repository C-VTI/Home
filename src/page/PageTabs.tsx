import { useDroppable } from "@dnd-kit/core";
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import type { Page } from "../../shared/widgets";
import { api, errorMessage } from "../api";
import { onPlainClick } from "../todo/TaskBits";
import { pageDropId } from "./Page";

/** Link auf eine Seite; die erste Seite ist auch ohne Parameter erreichbar. */
export const pageHref = (page: Page) => `/?page=${encodeURIComponent(page.slug)}`;

/** Die ToDo-Ansicht (F-TODO-01) – keine Seite, aber ein fester Tab hinter den Seiten. */
export const todoTabHref = "/?view=todo";

/**
 * Seiten als Tabs oben links, dahinter der feste Tab "ToDo". Echte Links, damit man sie in einem neuen Tab öffnen
 * oder als Lesezeichen ablegen kann; ein normaler Klick wechselt ohne Neuladen.
 */
export function PageTabs(props: {
  pages: Page[];
  current: Page;
  /** ToDo-Ansicht offen: dann ist keine Seite markiert. */
  todo: boolean;
  editing: boolean;
  onSelect: (page: Page) => void;
  onTodo: () => void;
  onAdd: () => void;
}) {
  const currentRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [props.current.id, props.todo]);

  const isCurrent = (p: Page) => !props.todo && p.id === props.current.id;

  return (
    <nav className="page-tabs" aria-label="Pages">
      {props.pages.map((p) => (
        <PageTab
          key={p.id}
          page={p}
          current={isCurrent(p)}
          // Im Bearbeiten-Modus nimmt der Tab einer anderen Seite ein gezogenes Widget auf.
          droppable={props.editing && !isCurrent(p)}
          tabRef={isCurrent(p) ? currentRef : undefined}
          onSelect={() => props.onSelect(p)}
        >
          {p.name}
        </PageTab>
      ))}
      {props.editing && (
        <button className="icon-button" title="New page" aria-label="New page" onClick={props.onAdd}>
          +
        </button>
      )}
      <a
        href={todoTabHref}
        className="todo-tab"
        ref={props.todo ? currentRef : undefined}
        aria-current={props.todo ? "page" : undefined}
        onClick={onPlainClick(props.onTodo)}
      >
        ToDo
      </a>
    </nav>
  );
}

function PageTab(props: {
  page: Page;
  current: boolean;
  droppable: boolean;
  tabRef?: Ref<HTMLAnchorElement>;
  onSelect: () => void;
  children: ReactNode;
}) {
  const drop = useDroppable({
    id: pageDropId(props.page.id),
    disabled: !props.droppable,
  });
  return (
    <a
      href={pageHref(props.page)}
      ref={(node) => {
        drop.setNodeRef(node);
        if (typeof props.tabRef === "function") props.tabRef(node);
        else if (props.tabRef) props.tabRef.current = node;
      }}
      className={drop.isOver ? "drop-target" : undefined}
      aria-current={props.current ? "page" : undefined}
      onClick={onPlainClick(props.onSelect)}
    >
      {props.children}
    </a>
  );
}

/** Im Bearbeiten-Modus: aktuelle Seite umbenennen, verschieben, löschen. */
export function PageBar(props: {
  pages: Page[];
  current: Page;
  /** true direkt nach dem Anlegen: Namensfeld bekommt den Fokus. */
  autoFocus: boolean;
  onChange: (pages: Page[], current: Page) => void;
}) {
  const { pages, current } = props;
  const [name, setName] = useState(current.name);
  const index = pages.findIndex((p) => p.id === current.id);
  useEffect(() => {
    setName(current.name);
  }, [current.id, current.name]);

  async function rename() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === current.name) return setName(current.name);
    try {
      const { page } = await api<{ page: Page }>(`/pages/${current.id}`, { name: trimmed }, "PATCH");
      props.onChange(
        pages.map((p) => (p.id === page.id ? page : p)),
        page,
      );
    } catch (err) {
      alert(errorMessage(err));
      setName(current.name);
    }
  }

  async function move(by: -1 | 1) {
    const reordered = [...pages];
    reordered.splice(index, 1);
    reordered.splice(index + by, 0, current);
    props.onChange(reordered, current);
    try {
      await api("/pages/order", { ids: reordered.map((p) => p.id) }, "PUT");
    } catch (err) {
      props.onChange(pages, current);
      alert(errorMessage(err));
    }
  }

  async function remove() {
    if (!confirm(`Delete the page “${current.name}” with all its widgets?`)) return;
    try {
      await api(`/pages/${current.id}`, undefined, "DELETE");
      const rest = pages.filter((p) => p.id !== current.id);
      props.onChange(rest, rest[Math.max(0, index - 1)]!);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <div className="page-bar">
      <span>Page:</span>
      <input
        aria-label="Page name"
        value={name}
        maxLength={40}
        autoFocus={props.autoFocus}
        onFocus={(e) => props.autoFocus && e.target.select()}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      {pages.length > 1 && (
        <>
          <button className="chip" disabled={index === 0} onClick={() => move(-1)} title="Move left">
            ←
          </button>
          <button
            className="chip"
            disabled={index === pages.length - 1}
            onClick={() => move(1)}
            title="Move right"
          >
            →
          </button>
          <button className="chip chip-danger" onClick={remove}>
            Delete page
          </button>
        </>
      )}
      <span className="hint page-url">
        Start page / bookmark: <a href={pageHref(current)}>{location.host + pageHref(current)}</a>
      </span>
    </div>
  );
}
