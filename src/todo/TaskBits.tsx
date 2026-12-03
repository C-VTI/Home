import { type KeyboardEvent, type MouseEvent, useState } from "react";
import { cleanTag, sameTag, todayString, urgency } from "../../shared/tasks";
import { useInterval } from "../widgets/useInterval";

/** Link innerhalb der App ohne Neuladen; die App reagiert auf "popstate". */
export function navigate(href: string) {
  history.pushState(null, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Für echte Links (neuer Tab mit Cmd/Ctrl bleibt möglich): normaler Klick navigiert in der App. */
export const inAppLink = (href: string) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(href);
};

/** Link auf die ToDo-Ansicht, optional gefiltert bzw. mit einem aufgeklappten Task. */
export function todoHref(opts: { tags?: string[]; task?: string } = {}) {
  const params = new URLSearchParams({ view: "todo" });
  for (const tag of opts.tags ?? []) params.append("tag", tag);
  if (opts.task) params.set("task", opts.task);
  return `/?${params}`;
}

/** Heutiges Datum; wechselt um Mitternacht, auch wenn die Seite offen bleibt. */
export function useToday() {
  const [today, setToday] = useState(todayString);
  useInterval(() => setToday(todayString()), 60 * 1000);
  return today;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

/** "Today", "Tomorrow", "Yesterday", innerhalb einer Woche der Wochentag, sonst "3 Dec". */
export function dueLabel(due: string, today: string) {
  const date = parseDay(due);
  const diff = Math.round((date.getTime() - parseDay(today).getTime()) / DAY_MS);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return date.toLocaleDateString("en-GB", { weekday: "long" });
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}

/** Fälligkeitsdatum; überfällig rot, heute hervorgehoben (F-TODO-07). */
export function DueBadge(props: { due: string; done: boolean; today: string }) {
  const level = urgency({ dueDate: props.due, done: props.done }, props.today);
  return (
    <span className={`due${level ? ` ${level}` : ""}`} title={`Due ${props.due}`}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      {dueLabel(props.due, props.today)}
    </span>
  );
}

/**
 * Tags wählen: Chips der gewählten Tags, darunter beim Tippen bzw. im Fokus die passenden
 * bestehenden Tags und "Create …" für einen neuen. Enter oder Komma übernimmt, Backspace
 * im leeren Feld entfernt den letzten. Die Vorschläge stehen im Fluss (kein Popup), damit sie
 * in Widgets mit overflow: hidden nicht abgeschnitten werden.
 */
export function TagInput(props: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
  placeholder?: string;
  /** false = nur bestehende Tags wählbar */
  allowCreate?: boolean;
}) {
  const { value, suggestions, allowCreate = true } = props;
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);

  const typed = cleanTag(text);
  const matches = suggestions
    .filter((s) => !value.some((v) => sameTag(v, s)))
    .filter((s) => s.toLocaleLowerCase().includes(typed.toLocaleLowerCase()))
    .slice(0, 12);
  const canCreate =
    allowCreate && typed !== "" && ![...suggestions, ...value].some((s) => sameTag(s, typed));
  const options = [...matches.map((tag) => ({ tag, create: false })), ...(canCreate ? [{ tag: typed, create: true }] : [])];

  function add(tag: string) {
    const existing = suggestions.find((s) => sameTag(s, tag)) ?? tag;
    if (!value.some((v) => sameTag(v, existing))) props.onChange([...value, existing]);
    setText("");
    setActive(0);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const option = options[active] ?? (typed && allowCreate ? { tag: typed } : undefined);
      if (option) add(option.tag);
    } else if (e.key === "Backspace" && text === "" && value.length) {
      props.onChange(value.slice(0, -1));
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = options.length || 1;
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
    } else if (e.key === "Escape") {
      // nur verwerfen; Verlassen des Feldes würde den Text sonst als Tag übernehmen
      setText("");
    }
  }

  return (
    <div className="tag-input">
      <div className="tag-input-field">
        {value.map((tag) => (
          <span key={tag} className="tag-chip">
            {tag}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              title="Remove"
              onClick={() => props.onChange(value.filter((v) => v !== tag))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={text}
          placeholder={value.length ? "" : (props.placeholder ?? "Add tags…")}
          aria-label="Add tag"
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            // Getippter, nicht übernommener Text wird beim Verlassen zum Tag
            if (typed && (allowCreate || suggestions.some((s) => sameTag(s, typed)))) add(typed);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {focused && options.length > 0 && (
        <div className="tag-options" role="listbox">
          {options.map((o, i) => (
            <button
              type="button"
              key={`${o.create}-${o.tag}`}
              role="option"
              aria-selected={i === active}
              className={`tag-option${i === active ? " active" : ""}${o.create ? " create" : ""}`}
              // mousedown verhindern, damit das Feld den Fokus behält
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(o.tag)}
            >
              {o.create ? `+ Create “${o.tag}”` : o.tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Eingabefeld zum schnellen Erfassen (F-TODO-03): Enter legt an, das Feld bleibt für den nächsten. */
export function QuickAdd(props: { onAdd: (title: string) => Promise<unknown>; placeholder?: string }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="quick-add"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() || busy) return;
        setBusy(true);
        const ok = await props.onAdd(title.trim());
        setBusy(false);
        if (ok) setTitle("");
      }}
    >
      <input
        value={title}
        maxLength={300}
        placeholder={props.placeholder ?? "Add a task…"}
        aria-label="New task"
        onChange={(e) => setTitle(e.target.value)}
      />
    </form>
  );
}
