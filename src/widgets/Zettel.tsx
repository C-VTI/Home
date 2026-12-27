import { useEffect, useRef, useState } from "react";
import type { WidgetOf } from "../../shared/widgets";
import type { ZettelItem } from "../../shared/zettel";
import { api, ApiError, errorMessage } from "../api";
import { useInterval } from "./useInterval";

const REFRESH_MS = 60_000;
/** So lange bleibt ein eben abgehakter Artikel durchgestrichen stehen (Rückgängig per Klick). */
const UNDO_MS = 2500;
/** Längere Listen sind bis hierhin eingeklappt. */
const COLLAPSED_COUNT = 20;

/** Offene Artikel einer Einkaufsliste aus Zettel, in deren Reihenfolge (nach Abteilung); abhaken direkt hier (F-ZET-03). */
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
  const [all, setAll] = useState(false);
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

  const shown = all ? items : items.slice(0, COLLAPSED_COUNT);
  const more = items.length - COLLAPSED_COUNT;
  return (
    <div className="zettel">
      {items.length === 0 && <p className="hint">Nothing to buy.</p>}
      <ul>
        {shown.map((i) => {
          const details = [i.amount, i.note].filter(Boolean).join(" · ");
          return (
            <li key={i.id} className={done.has(i.id) ? "done" : undefined}>
              <label title={[i.category, details].filter(Boolean).join(" · ")}>
                <input
                  type="checkbox"
                  className="task-check"
                  checked={done.has(i.id)}
                  onChange={(e) => toggle(i.id, e.target.checked)}
                />
                <span className="zettel-text">
                  <span className="zettel-name">{i.name}</span>
                  {details && <span className="zettel-details"> {details}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <button type="button" className="link zettel-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show less" : `+ ${more} more`}
        </button>
      )}
      {error !== null && <p className="error">{errorMessage(error)}</p>}
    </div>
  );
}
