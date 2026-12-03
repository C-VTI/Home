/** Typen und Regeln für Tasks (F-TODO), gemeinsam für Frontend und API. */

export type TaskStep = { id: string; title: string; done: boolean };

export type Task = {
  id: string;
  title: string;
  /** Markdown, "" = keine Notizen */
  notes: string;
  url: string | null;
  tags: string[];
  steps: TaskStep[];
  /** "YYYY-MM-DD" ohne Uhrzeit, null = kein Datum */
  dueDate: string | null;
  done: boolean;
  /** ISO-Zeitpunkt des Abhakens, null = offen */
  doneAt: string | null;
  position: number;
  createdAt: string;
};

/** Erledigte Tasks werden so lange nach dem Abhaken gelöscht (F-TODO-06). */
export const DONE_KEEP_MS = 3 * 24 * 60 * 60 * 1000;

export const TAG_MAX = 30;
export const TAGS_PER_TASK = 20;

/** "  Work   stuff " → "Work stuff"; zu lange Tags werden gekürzt. */
export const cleanTag = (tag: string) => tag.trim().replace(/\s+/g, " ").slice(0, TAG_MAX).trim();

const tagKey = (tag: string) => tag.toLocaleLowerCase();
export const sameTag = (a: string, b: string) => tagKey(a) === tagKey(b);

/**
 * Bereinigt eine Tag-Liste: leere und doppelte (ohne Rücksicht auf Gross-/Kleinschreibung) entfernt.
 * Gibt es einen Tag schon in `known`, wird dessen Schreibweise übernommen ("work" → "Work").
 */
export function normalizeTags(tags: string[], known: string[] = []) {
  const result: string[] = [];
  for (const raw of tags) {
    const tag = cleanTag(raw);
    if (!tag || result.some((t) => sameTag(t, tag))) continue;
    result.push(known.find((k) => sameTag(k, tag)) ?? tag);
  }
  return result.slice(0, TAGS_PER_TASK);
}

/** Alle Tags der Tasks, alphabetisch. */
export function allTags(tasks: Pick<Task, "tags">[]) {
  const tags: string[] = [];
  for (const t of tasks) for (const tag of t.tags) if (!tags.some((x) => sameTag(x, tag))) tags.push(tag);
  return tags.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** Filter der ToDo-Ansicht und des Widgets: mehrere Tags gelten als "oder" (F-TODO-08). */
export type TaskFilter = { tags: string[]; untagged: boolean };

export function matchesFilter(task: Pick<Task, "tags">, filter: TaskFilter) {
  if (!filter.tags.length && !filter.untagged) return true;
  if (filter.untagged && task.tags.length === 0) return true;
  return task.tags.some((t) => filter.tags.some((f) => sameTag(f, t)));
}

/** Heute als "YYYY-MM-DD" in der Zeitzone des Browsers (F-TODO-07). */
export function todayString(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type Urgency = "overdue" | "today" | null;

export function urgency(task: Pick<Task, "dueDate" | "done">, today: string): Urgency {
  if (task.done || !task.dueDate) return null;
  if (task.dueDate < today) return "overdue";
  return task.dueDate === today ? "today" : null;
}

/**
 * Reihenfolge im Widget (F-TODO-09): überfällige und heutige nach Datum zuoberst,
 * danach alle übrigen in der eigenen Reihenfolge.
 */
export function widgetOrder<T extends Pick<Task, "dueDate" | "done">>(tasks: T[], today: string) {
  const urgent = tasks.filter((t) => urgency(t, today)).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  return [...urgent, ...tasks.filter((t) => !urgency(t, today))];
}
