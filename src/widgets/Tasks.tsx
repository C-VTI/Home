import { useState } from "react";
import { matchesFilter, urgency, widgetOrder } from "../../shared/tasks";
import type { WidgetOf } from "../../shared/widgets";
import { createTask, updateTask, useTasks } from "../todo/store";
import { DueBadge, inAppLink, QuickAdd, todoHref, useToday } from "../todo/TaskBits";
import { Favicon } from "./Bookmarks";

/** So lange bleibt ein eben abgehakter Task durchgestrichen stehen (Rückgängig per Klick). */
const UNDO_MS = 2500;

/**
 * Offene Tasks mit den gewählten Tags (F-TODO-09): überfällige und heutige zuoberst, dann die
 * übrigen in der eigenen Reihenfolge. Abhaken und erfassen direkt hier.
 */
export function TasksWidget({ widget, editing }: { widget: WidgetOf<"tasks">; editing: boolean }) {
  const { tags, count } = widget.config;
  const { tasks, failed } = useTasks();
  const today = useToday();
  const [justDone, setJustDone] = useState<string[]>([]);

  if (failed) return <p className="hint">Your tasks could not be loaded.</p>;
  if (!tasks) return <p className="hint">Loading…</p>;

  // Eben abgehakte für die Reihenfolge wie offene behandeln, damit sie nicht springen.
  const candidates = tasks
    .filter((t) => (!t.done || justDone.includes(t.id)) && matchesFilter(t, { tags, untagged: false }))
    .map((t) => (justDone.includes(t.id) ? { ...t, done: false, reallyDone: t.done } : { ...t, reallyDone: t.done }));
  const ordered = widgetOrder(candidates, today);
  const shown = ordered.slice(0, count);
  const more = ordered.length - shown.length;

  function toggle(id: string, done: boolean) {
    void updateTask(id, { done });
    if (done) {
      setJustDone((ids) => [...ids, id]);
      setTimeout(() => setJustDone((ids) => ids.filter((x) => x !== id)), UNDO_MS);
    } else {
      setJustDone((ids) => ids.filter((x) => x !== id));
    }
  }

  return (
    <div className="tasks-widget">
      {shown.length === 0 ? (
        <p className="hint">
          {tags.length ? `No open tasks tagged ${tags.join(" or ")}.` : "No open tasks."}
        </p>
      ) : (
        <ul className="task-list compact">
          {shown.map((t) => {
            const href = todoHref({ task: t.id });
            return (
              <li key={t.id} className={`task${t.reallyDone ? " done" : ""}${urgency(t, today) ? ` ${urgency(t, today)}` : ""}`}>
                <div className="task-row">
                  <input
                    type="checkbox"
                    className="task-check"
                    checked={t.reallyDone}
                    aria-label={t.reallyDone ? "Mark as open" : "Mark as done"}
                    onChange={(e) => toggle(t.id, e.target.checked)}
                  />
                  <div className="task-main">
                    <a className="task-title" href={href} onClick={inAppLink(href)} title="Open in ToDo">
                      {t.title}
                    </a>
                    {(t.dueDate || t.steps.length > 0) && (
                      <div className="task-meta">
                        {t.dueDate && <DueBadge due={t.dueDate} done={t.reallyDone} today={today} />}
                        {t.steps.length > 0 && (
                          <span className="steps-progress">
                            ☑ {t.steps.filter((s) => s.done).length}/{t.steps.length}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  {t.url && (
                    <a className="task-link" href={t.url} target="_blank" rel="noopener noreferrer" title={t.url}>
                      <Favicon url={t.url} title={t.title} />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!editing && (
        <QuickAdd
          placeholder={tags.length ? `Add a task (${tags.join(", ")})…` : "Add a task…"}
          onAdd={(title) => createTask({ title, tags })}
        />
      )}
      <a className="tasks-more" href={todoHref({ tags })} onClick={inAppLink(todoHref({ tags }))}>
        {more > 0 ? `+ ${more} more` : "Open ToDo"} →
      </a>
    </div>
  );
}
