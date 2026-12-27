import { useEffect, useRef, useState } from "react";
import type { WidgetOf } from "../../shared/widgets";
import type { ZettelItem } from "../../shared/zettel";
import { api, ApiError, errorMessage } from "../api";
import { useInterval } from "./useInterval";

const REFRESH_MS = 60_000;
/** So lange bleibt ein eben abgehakter Artikel durchgestrichen stehen (Rückgängig per Klick). */
const UNDO_MS = 2500;

/** Offene Artikel einer Einkaufsliste aus Zettel, nach Abteilung; abhaken direkt hier (F-ZET-03). */
export function ZettelWidget({ widget }: { widget: WidgetOf<"zettel"> }) {
  const { listId } = widget.config;
  if (!listId) return <p className="hint">Choose a list in the widget settings (Edit → ⚙).</p>;
  // key: Beim Wechsel der Liste beginnt alles von vorn
  return <ShoppingList key={listId} listId={listId} />;
}

function ShoppingList({ listId }: { listId: string }) {
  const path = `/zettel/lists/${encodeURIComponent(listId)}`;
  const [items, setItems] = useState<ZettelItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  /** Laufende Rückgängig-Fristen pro Artikel. */
  const timers = useRef(new Map<string, number>());
  /** Zählt Klicks: Eine vorher gestartete Abfrage darf das Abhaken nicht überschreiben. */
  const changes = useRef(0);
  /** Klicks nacheinander senden, damit Abhaken und Rückgängig in der richtigen Reihenfolge ankommen. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  function load() {
    if (timers.current.size) return; // wird nach Ablauf der Frist nachgeholt
    const before = changes.current;
    api<{ items: ZettelItem[] }>(path)
      .then((r) => {
        if (changes.current !== before) return;
        setItems(r.items);
        setDone(new Set());
        setError(null);
      })
      .catch((err) => changes.current === before && setError(err));
  }

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    const running = timers.current;
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      running.forEach((timer) => clearTimeout(timer));
      running.clear();
    };
  }, []);
  useInterval(load, REFRESH_MS);

  function mark(id: string, isDone: boolean) {
    setDone((ids) => {
      const next = new Set(ids);
      if (isDone) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggle(id: string, isDone: boolean) {
    changes.current++;
    mark(id, isDone);
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);

    const sent = queue.current.then(() => api(`${path}/done`, { itemId: id, done: isDone }));
    queue.current = sent.catch(() => {});
    sent.catch((err) => {
      changes.current++;
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      mark(id, !isDone);
      setError(err);
    });

    if (isDone)
      timers.current.set(
        id,
        window.setTimeout(async () => {
          // Erst ausblenden, wenn Zettel das Abhaken bestätigt hat
          if (!(await sent.then(() => true, () => false)) || !timers.current.delete(id)) return;
          setItems((list) => list!.filter((i) => i.id !== id));
          mark(id, false);
          load();
        }, UNDO_MS),
      );
  }

  if (error instanceof ApiError && error.code === "zettel_disconnected")
    return <p className="hint">{errorMessage(error)}</p>;
  if (error instanceof ApiError && error.status === 404)
    return <p className="hint">This list no longer exists. Choose another one in the widget settings (Edit → ⚙).</p>;
  if (!items) return <p className="hint">{error ? errorMessage(error) : "Loading…"}</p>;

  const categories = [...new Set(items.map((i) => i.category))];
  return (
    <div className="zettel">
      {items.length === 0 && <p className="hint">Nothing to buy.</p>}
      {categories.map((category) => (
        <section key={category}>
          {category && <h3>{category}</h3>}
          <ul className="task-list compact">
            {items
              .filter((i) => i.category === category)
              .map((i) => (
                <li key={i.id} className={`task${done.has(i.id) ? " done" : ""}`}>
                  <label className="task-row">
                    <input
                      type="checkbox"
                      className="task-check"
                      checked={done.has(i.id)}
                      onChange={(e) => toggle(i.id, e.target.checked)}
                    />
                    <span className="task-main">
                      <span className="task-title">{i.name}</span>
                      {(i.amount || i.note) && (
                        <span className="task-meta">{[i.amount, i.note].filter(Boolean).join(" · ")}</span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {error !== null && <p className="error">{errorMessage(error)}</p>}
    </div>
  );
}
