import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type CSSProperties, type HTMLAttributes, lazy, type Ref, Suspense, useEffect, useState } from "react";
import { allTags, matchesFilter, sameTag, type Task, type TaskFilter, type TaskStep, urgency } from "../../shared/tasks";
import { Favicon, fullUrlOf } from "../widgets/Bookmarks";
import { MarkdownHelp } from "../widgets/Notes";
import { createTask, deleteTag, deleteTask, moveTask, renameTag, updateTask, useTasks } from "./store";
import { DueBadge, QuickAdd, TagInput, todoHref, useToday } from "./TaskBits";

const NoteMarkdown = lazy(() => import("../widgets/NoteMarkdown"));

/** Filter aus der URL: /?view=todo&tag=Work&tag=Home bzw. &untagged=1 */
function filterFromUrl(): TaskFilter {
  const params = new URLSearchParams(location.search);
  return { tags: params.getAll("tag").filter(Boolean), untagged: params.get("untagged") === "1" };
}

/** ToDo-Ansicht (F-TODO): Liste mit schnellem Erfassen, erledigte darunter, Tags als Filter. */
export function TodoView() {
  const { tasks, failed } = useTasks();
  const today = useToday();
  const [filter, setFilter] = useState(filterFromUrl);
  // ?task=<id> (Klick im Widget): diesen Task aufgeklappt zeigen
  const [openId, setOpenId] = useState(() => new URLSearchParams(location.search).get("task"));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Filter in der URL, damit man ihn als Lesezeichen setzen kann; ?task= fällt dabei weg.
  useEffect(() => {
    const url = todoHref({ tags: filter.tags }) + (filter.untagged ? "&untagged=1" : "");
    history.replaceState(null, "", url);
  }, [filter]);

  const loaded = tasks !== null;
  useEffect(() => {
    if (loaded && openId) document.getElementById(`task-${openId}`)?.scrollIntoView({ block: "center" });
  }, [loaded]);

  if (failed) return <p className="empty">Could not load your tasks. Please reload.</p>;
  if (!tasks) return null;

  const suggestions = allTags(tasks);
  const visible = tasks.filter((t) => matchesFilter(t, filter));
  const open = visible.filter((t) => !t.done);
  const done = visible.filter((t) => t.done).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
  const filtered = filter.tags.length > 0 || filter.untagged;
  const toggleOpen = (id: string) => setOpenId((o) => (o === id ? null : id));
  const showTag = (tag: string) => setFilter({ tags: [tag], untagged: false });

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) void moveTask(String(active.id), String(over.id));
  }

  const itemProps = { today, suggestions, onTag: showTag };

  return (
    <div className="todo">
      <TagSidebar tasks={tasks} tags={suggestions} filter={filter} onChange={setFilter} />
      <div className="todo-main">
        <section className="todo-panel">
          <QuickAdd
            placeholder={
              filter.tags.length ? `Add a task tagged ${filter.tags.join(", ")}…` : "Add a task…"
            }
            onAdd={(title) => createTask({ title, tags: filter.tags })}
          />
          {open.length === 0 ? (
            <p className="hint todo-empty">
              {tasks.some((t) => !t.done)
                ? "No open tasks with these tags."
                : "No open tasks. Type above and press Enter to add one."}
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={open.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                <ul className="task-list">
                  {open.map((t) => (
                    <SortableTask
                      key={t.id}
                      task={t}
                      expanded={openId === t.id}
                      onToggle={() => toggleOpen(t.id)}
                      {...itemProps}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </section>
        {done.length > 0 && (
          <section className="todo-panel todo-done">
            <h3>
              Done <span className="muted">· removed after 3 days</span>
            </h3>
            <ul className="task-list">
              {done.map((t) => (
                <TaskItem
                  key={t.id}
                  task={t}
                  expanded={openId === t.id}
                  onToggle={() => toggleOpen(t.id)}
                  {...itemProps}
                />
              ))}
            </ul>
          </section>
        )}
        {filtered && (
          <button className="link todo-show-all" onClick={() => setFilter({ tags: [], untagged: false })}>
            Show all tasks
          </button>
        )}
      </div>
    </div>
  );
}

// ── Tags ─────────────────────────────────────────────────────

/** Tag-Liste rechts (auf schmalen Bildschirmen oben): filtern, umbenennen, löschen (F-TODO-08). */
function TagSidebar(props: {
  tasks: Task[];
  tags: string[];
  filter: TaskFilter;
  onChange: (filter: TaskFilter) => void;
}) {
  const { filter } = props;
  const [editing, setEditing] = useState(false);
  const open = props.tasks.filter((t) => !t.done);
  const count = (tag: string) => open.filter((t) => t.tags.some((x) => sameTag(x, tag))).length;
  const selected = (tag: string) => filter.tags.some((f) => sameTag(f, tag));
  const toggle = (tag: string) =>
    props.onChange({
      ...filter,
      tags: selected(tag) ? filter.tags.filter((f) => !sameTag(f, tag)) : [...filter.tags, tag],
    });

  async function rename(tag: string) {
    const to = prompt(`Rename the tag “${tag}” on all tasks to:`, tag)?.trim();
    if (!to || to === tag) return;
    const result = await renameTag(tag, to);
    if (result && selected(tag))
      props.onChange({ ...filter, tags: [...filter.tags.filter((f) => !sameTag(f, tag)), result] });
  }

  async function remove(tag: string) {
    if (!confirm(`Remove the tag “${tag}” from all tasks? The tasks stay.`)) return;
    await deleteTag(tag);
    if (selected(tag)) props.onChange({ ...filter, tags: filter.tags.filter((f) => !sameTag(f, tag)) });
  }

  return (
    <nav className="todo-panel todo-tags" aria-label="Tags">
      <div className="todo-tags-header">
        <h3>Tags</h3>
        {props.tags.length > 0 && (
          <button className="link" onClick={() => setEditing((e) => !e)}>
            {editing ? "Done" : "Edit"}
          </button>
        )}
      </div>
      <ul>
        <li>
          <button
            className="tag-filter"
            aria-pressed={!filter.tags.length && !filter.untagged}
            onClick={() => props.onChange({ tags: [], untagged: false })}
          >
            <span>All</span>
            <span className="count">{open.length}</span>
          </button>
        </li>
        {props.tags.map((tag) => (
          <li key={tag}>
            <button className="tag-filter" aria-pressed={selected(tag)} onClick={() => toggle(tag)}>
              <span>{tag}</span>
              <span className="count">{count(tag)}</span>
            </button>
            {editing && (
              <span className="tag-edit">
                <button className="icon-button" title="Rename" aria-label={`Rename ${tag}`} onClick={() => rename(tag)}>
                  ✎
                </button>
                <button className="icon-button" title="Delete" aria-label={`Delete ${tag}`} onClick={() => remove(tag)}>
                  ✕
                </button>
              </span>
            )}
          </li>
        ))}
        <li>
          <button
            className="tag-filter"
            aria-pressed={filter.untagged}
            onClick={() => props.onChange({ ...filter, untagged: !filter.untagged })}
          >
            <span className="muted">No tag</span>
            <span className="count">{open.filter((t) => t.tags.length === 0).length}</span>
          </button>
        </li>
      </ul>
      {props.tags.length > 1 && !editing && <p className="hint">Select several to see tasks with any of them.</p>}
    </nav>
  );
}

// ── Ein Task ─────────────────────────────────────────────────

type ItemProps = {
  task: Task;
  today: string;
  expanded: boolean;
  suggestions: string[];
  onToggle: () => void;
  onTag: (tag: string) => void;
};

function SortableTask(props: ItemProps) {
  const s = useSortable({ id: props.task.id });
  return (
    <TaskItem
      {...props}
      rootRef={s.setNodeRef}
      style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }}
      dragging={s.isDragging}
      handle={{
        ref: s.setActivatorNodeRef,
        props: { ...s.attributes, ...s.listeners } as HTMLAttributes<HTMLElement>,
      }}
    />
  );
}

function TaskItem(
  props: ItemProps & {
    rootRef?: Ref<HTMLLIElement>;
    style?: CSSProperties;
    dragging?: boolean;
    handle?: { ref: (el: HTMLElement | null) => void; props: HTMLAttributes<HTMLElement> };
  },
) {
  const { task, today, expanded } = props;
  const stepsDone = task.steps.filter((s) => s.done).length;
  const className = ["task", task.done && "done", urgency(task, today), expanded && "expanded", props.dragging && "dragging"]
    .filter(Boolean)
    .join(" ");

  return (
    <li id={`task-${task.id}`} ref={props.rootRef} style={props.style} className={className}>
      <div className="task-row">
        {props.handle && (
          <button
            type="button"
            className="icon-button task-grip"
            ref={props.handle.ref}
            title="Drag to reorder"
            aria-label="Drag to reorder"
            {...props.handle.props}
          >
            <GripIcon />
          </button>
        )}
        <input
          type="checkbox"
          className="task-check"
          checked={task.done}
          aria-label={task.done ? "Mark as open" : "Mark as done"}
          onChange={(e) => updateTask(task.id, { done: e.target.checked })}
        />
        <div className="task-main">
          <button className="task-title" aria-expanded={expanded} onClick={props.onToggle}>
            {task.title}
          </button>
          {(task.dueDate || task.steps.length > 0 || task.notes || task.tags.length > 0) && (
            <div className="task-meta">
              {task.dueDate && <DueBadge due={task.dueDate} done={task.done} today={today} />}
              {task.steps.length > 0 && (
                <span className={`steps-progress${stepsDone === task.steps.length ? " complete" : ""}`} title="Steps done">
                  ☑ {stepsDone}/{task.steps.length}
                </span>
              )}
              {task.notes && !expanded && (
                <span className="muted" title="Has notes">
                  ≡ Notes
                </span>
              )}
              {task.tags.map((tag) => (
                <button key={tag} className="tag-chip" title={`Show tasks tagged ${tag}`} onClick={() => props.onTag(tag)}>
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
        {task.url && (
          <a className="task-link" href={task.url} target="_blank" rel="noopener noreferrer" title={task.url}>
            <Favicon url={task.url} title={task.title} />
          </a>
        )}
      </div>
      {expanded && <TaskDetails task={task} suggestions={props.suggestions} />}
    </li>
  );
}

/** Aufgeklappter Task: alle Felder direkt bearbeiten, jede Änderung wird sofort gespeichert (F-TODO-04). */
function TaskDetails({ task, suggestions }: { task: Task; suggestions: string[] }) {
  const [title, setTitle] = useState(task.title);
  const [url, setUrl] = useState(task.url ?? "");
  const [urlError, setUrlError] = useState(false);
  useEffect(() => setTitle(task.title), [task.title]);
  useEffect(() => setUrl(task.url ?? ""), [task.url]);

  function saveTitle() {
    const trimmed = title.trim();
    if (!trimmed) return setTitle(task.title);
    if (trimmed !== task.title) void updateTask(task.id, { title: trimmed });
  }

  function saveUrl() {
    const value = url.trim() ? fullUrlOf(url) : null;
    if (value !== null && !URL.canParse(value)) return setUrlError(true);
    setUrlError(false);
    if (value !== task.url) void updateTask(task.id, { url: value });
  }

  async function remove() {
    if (confirm(`Delete the task “${task.title}”?`)) await deleteTask(task.id);
  }

  return (
    <div className="task-details">
      <input
        className="task-title-input"
        aria-label="Title"
        value={title}
        maxLength={300}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <div className="task-fields">
        <label>
          Due date
          <span className="due-field">
            <input
              type="date"
              value={task.dueDate ?? ""}
              onChange={(e) => updateTask(task.id, { dueDate: e.target.value || null })}
            />
            {task.dueDate && (
              <button type="button" className="link" onClick={() => updateTask(task.id, { dueDate: null })}>
                Clear
              </button>
            )}
          </span>
        </label>
        <label>
          Link
          <input
            type="text"
            inputMode="url"
            placeholder="example.com/…"
            value={url}
            aria-invalid={urlError}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={saveUrl}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </label>
      </div>
      <div className="field">
        <span className="field-label">Tags</span>
        <TagInput
          value={task.tags}
          suggestions={suggestions}
          onChange={(tags) => updateTask(task.id, { tags })}
        />
      </div>
      <StepsEditor steps={task.steps} onChange={(steps) => updateTask(task.id, { steps })} />
      <NotesEditor notes={task.notes} onSave={(notes) => updateTask(task.id, { notes })} />
      <div className="task-footer">
        <span className="hint">
          Created {new Date(task.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </span>
        <button type="button" className="link danger-link" onClick={remove}>
          Delete task
        </button>
      </div>
    </div>
  );
}

/** Schritte als Checkliste; erledigen schliesst den Task nicht ab (F-TODO-06). */
function StepsEditor(props: { steps: TaskStep[]; onChange: (steps: TaskStep[]) => void }) {
  const { steps } = props;
  const [text, setText] = useState("");
  const change = (id: string, patch: Partial<TaskStep> | null) =>
    props.onChange(
      patch ? steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) : steps.filter((s) => s.id !== id),
    );

  return (
    <div className="field">
      <span className="field-label">
        Steps{steps.length > 0 && ` · ${steps.filter((s) => s.done).length}/${steps.length}`}
      </span>
      {steps.length > 0 && (
        <ul className="steps">
          {steps.map((s) => (
            <StepRow key={s.id} step={s} onChange={(patch) => change(s.id, patch)} />
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          props.onChange([...steps, { id: crypto.randomUUID(), title: text.trim(), done: false }]);
          setText("");
        }}
      >
        <input
          className="step-add"
          placeholder="Add a step…"
          aria-label="New step"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </form>
    </div>
  );
}

function StepRow(props: { step: TaskStep; onChange: (patch: Partial<TaskStep> | null) => void }) {
  const { step } = props;
  const [title, setTitle] = useState(step.title);
  useEffect(() => setTitle(step.title), [step.title]);

  return (
    <li className={`step${step.done ? " done" : ""}`}>
      <input
        type="checkbox"
        checked={step.done}
        aria-label={step.done ? "Mark step as open" : "Mark step as done"}
        onChange={(e) => props.onChange({ done: e.target.checked })}
      />
      <input
        className="step-title"
        aria-label="Step"
        value={title}
        maxLength={300}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => {
          const trimmed = title.trim();
          if (!trimmed) props.onChange(null);
          else if (trimmed !== step.title) props.onChange({ title: trimmed });
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <button type="button" className="icon-button" title="Remove step" aria-label="Remove step" onClick={() => props.onChange(null)}>
        ✕
      </button>
    </li>
  );
}

/** Notizen in Markdown: angezeigt wie im Notiz-Widget, ein Klick auf "Edit notes" öffnet das Textfeld. */
function NotesEditor(props: { notes: string; onSave: (notes: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(props.notes);
  useEffect(() => {
    if (!editing) setText(props.notes);
  }, [props.notes, editing]);

  if (props.notes && !editing) {
    return (
      <div className="field">
        <span className="field-label">
          Notes
          <button type="button" className="link" onClick={() => setEditing(true)}>
            Edit notes
          </button>
        </span>
        <div className="notes task-notes">
          <Suspense fallback={<p style={{ whiteSpace: "pre-wrap" }}>{props.notes}</p>}>
            <NoteMarkdown text={props.notes} />
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <div className="field">
      <span className="field-label">Notes</span>
      <textarea
        className="notes-editor"
        value={text}
        autoFocus={editing}
        rows={Math.max(2, text.split("\n").length + 1)}
        placeholder="Notes… Markdown works: **bold**, - lists, [links](https://…)"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          setEditing(false);
          if (text !== props.notes) void props.onSave(text);
        }}
      />
      <MarkdownHelp />
    </div>
  );
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[5, 12, 19].map((y) => (
        <g key={y}>
          <circle cx="9" cy={y} r="1.6" />
          <circle cx="15" cy={y} r="1.6" />
        </g>
      ))}
    </svg>
  );
}
