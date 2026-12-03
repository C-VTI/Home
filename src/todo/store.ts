import { arrayMove } from "@dnd-kit/sortable";
import { useEffect, useSyncExternalStore } from "react";
import { allTags, normalizeTags, type Task } from "../../shared/tasks";
import { api, errorMessage } from "../api";

/**
 * Alle Tasks des Benutzers, einmal geladen und von der ToDo-Ansicht und allen Tasks-Widgets geteilt.
 * Änderungen erscheinen sofort und werden im Hintergrund gespeichert; schlägt das fehl, gilt
 * wieder der vorherige Stand.
 */
type State = { tasks: Task[] | null; failed: boolean };

let state: State = { tasks: null, failed: false };
let loadedAt = 0;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Nach so langer Zeit werden die Tasks neu geladen, wenn der Browser-Tab wieder sichtbar wird. */
const STALE_MS = 60 * 1000;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

const setTasks = (update: (tasks: Task[]) => Task[]) => set({ tasks: update(state.tasks ?? []) });

const byPosition = (a: Task, b: Task) => a.position - b.position;

function load() {
  loading ??= api<{ tasks: Task[] }>("/tasks")
    .then((r) => {
      loadedAt = Date.now();
      set({ tasks: r.tasks, failed: false });
    })
    .catch(() => set({ failed: state.tasks === null }))
    .finally(() => (loading = null));
  return loading;
}

function refreshIfStale() {
  if (Date.now() - loadedAt > STALE_MS) void load();
}

// Auf einem anderen Gerät geänderte Tasks: beim Zurückkehren in den Tab neu laden.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.tasks) refreshIfStale();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tasks (null = werden geladen) und ob das Laden fehlgeschlagen ist. */
export function useTasks() {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (!state.tasks) void load();
    else refreshIfStale();
  }, []);
  return current;
}

/** Bestehende Tags, z. B. für Vorschläge. */
export const knownTags = () => allTags(state.tasks ?? []);

/** Optimistisch ändern; bei einem Fehler Stand zurücksetzen und melden. */
async function optimistic<T>(change: (tasks: Task[]) => Task[], request: () => Promise<T>) {
  const before = state.tasks;
  setTasks(change);
  try {
    return await request();
  } catch (err) {
    set({ tasks: before });
    alert(errorMessage(err));
    return undefined;
  }
}

const replace = (task: Task) => setTasks((ts) => ts.map((t) => (t.id === task.id ? task : t)));

export type TaskInput = Partial<Pick<Task, "notes" | "url" | "tags" | "steps" | "dueDate">> & {
  title: string;
};
export type TaskPatch = Partial<Omit<TaskInput, "title">> & { title?: string; done?: boolean };

export async function createTask(input: TaskInput) {
  const tags = normalizeTags(input.tags ?? [], knownTags());
  try {
    const { task } = await api<{ task: Task }>("/tasks", { ...input, tags });
    setTasks((ts) => [task, ...ts].sort(byPosition));
    return task;
  } catch (err) {
    alert(errorMessage(err));
    return undefined;
  }
}

export async function updateTask(id: string, patch: TaskPatch) {
  const local: Partial<Task> = { ...patch };
  if (patch.tags) local.tags = normalizeTags(patch.tags, knownTags());
  if (patch.done !== undefined) local.doneAt = patch.done ? new Date().toISOString() : null;
  const result = await optimistic(
    (ts) => ts.map((t) => (t.id === id ? { ...t, ...local } : t)),
    () => api<{ task: Task }>(`/tasks/${id}`, patch, "PATCH"),
  );
  if (result) replace(result.task);
}

export function deleteTask(id: string) {
  return optimistic(
    (ts) => ts.filter((t) => t.id !== id),
    () => api(`/tasks/${id}`, undefined, "DELETE"),
  );
}

/**
 * Verschiebt einen Task an die Stelle eines anderen. Es gibt eine Reihenfolge für alle Tasks
 * (auch erledigte, damit sie beim Wieder-Öffnen an ihre alte Stelle kommen): In einer gefilterten
 * Ansicht landet der Task so vor bzw. hinter dem Ziel, die ausgeblendeten bleiben, wo sie sind.
 */
export function moveTask(activeId: string, overId: string) {
  const all = [...(state.tasks ?? [])].sort(byPosition);
  const from = all.findIndex((t) => t.id === activeId);
  const to = all.findIndex((t) => t.id === overId);
  if (from < 0 || to < 0 || from === to) return;
  const reordered = arrayMove(all, from, to).map((t, position) => ({ ...t, position }));
  return optimistic(
    () => reordered,
    () => api("/tasks/order", { ids: reordered.map((t) => t.id) }, "PUT"),
  );
}

/** Tag bei allen Tasks umbenennen bzw. löschen; danach neu laden (Zusammenführen macht der Server). */
export async function renameTag(from: string, to: string) {
  try {
    const { tag } = await api<{ tag: string }>("/tasks/tags/rename", { from, to });
    await load();
    return tag;
  } catch (err) {
    alert(errorMessage(err));
    return undefined;
  }
}

export async function deleteTag(name: string) {
  try {
    await api("/tasks/tags/delete", { name });
    await load();
  } catch (err) {
    alert(errorMessage(err));
  }
}
