import { and, asc, eq, isNotNull, lt, min } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { allTags, DONE_KEEP_MS, normalizeTags, sameTag, type Task, TAG_MAX } from "../../shared/tasks";
import { tasks } from "../db/schema";
import type { AppEnv, Db } from "../env";
import { requireUser } from "../lib/session";
import { json } from "../lib/validate";

const tag = z.string().trim().min(1).max(TAG_MAX * 2);

const taskInput = z.object({
  title: z.string().trim().min(1).max(300),
  notes: z.string().max(20_000).optional(),
  url: z.url({ protocol: /^https?$/ }).max(2000).nullable().optional(),
  tags: z.array(tag).max(50).optional(),
  steps: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        title: z.string().trim().min(1).max(300),
        done: z.boolean(),
      }),
    )
    .max(100)
    .optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

const taskPatch = taskInput.partial().extend({ done: z.boolean().optional() });

type TaskRow = typeof tasks.$inferSelect;

const toTask = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  notes: row.notes,
  url: row.url,
  tags: row.tags,
  steps: row.steps,
  dueDate: row.dueDate,
  done: row.doneAt !== null,
  doneAt: row.doneAt?.toISOString() ?? null,
  position: row.position,
  createdAt: row.createdAt.toISOString(),
});

const listTasks = (db: Db, userId: string) =>
  db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.position));

/** Tags in der Schreibweise, die der Benutzer schon verwendet ("work" → "Work"). */
async function knownTags(db: Db, userId: string) {
  const rows = await db.select({ tags: tasks.tags }).from(tasks).where(eq(tasks.userId, userId));
  return allTags(rows);
}

async function ownedTask(db: Db, userId: string, id: string) {
  return db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .get();
}

/** Ändert die Tags aller Tasks eines Benutzers (Umbenennen, Löschen) in einem Batch. */
async function rewriteTags(db: Db, userId: string, change: (tags: string[]) => string[]) {
  const rows = await listTasks(db, userId);
  const updates = rows.flatMap((row) => {
    const next = change(row.tags);
    if (JSON.stringify(next) === JSON.stringify(row.tags)) return [];
    return [db.update(tasks).set({ tags: next, updatedAt: new Date() }).where(eq(tasks.id, row.id))];
  });
  if (updates.length) await db.batch(updates as [(typeof updates)[0], ...typeof updates]);
}

export const taskRoutes = new Hono<AppEnv>()
  .use(requireUser)

  /** Alle Tasks des Benutzers. Vorher werden erledigte gelöscht, die älter als 3 Tage sind (E-08). */
  .get("/", async (c) => {
    const userId = c.var.user.id;
    await c.var.db
      .delete(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          isNotNull(tasks.doneAt),
          lt(tasks.doneAt, new Date(Date.now() - DONE_KEEP_MS)),
        ),
      );
    const rows = await listTasks(c.var.db, userId);
    return c.json({ tasks: rows.map(toTask) });
  })

  /** Neue Tasks stehen oben: Position kleiner als die aller bisherigen. */
  .post("/", json(taskInput), async (c) => {
    const userId = c.var.user.id;
    const input = c.req.valid("json");
    const first = await c.var.db
      .select({ value: min(tasks.position) })
      .from(tasks)
      .where(eq(tasks.userId, userId))
      .get();
    const [row] = await c.var.db
      .insert(tasks)
      .values({
        id: crypto.randomUUID(),
        userId,
        title: input.title,
        notes: input.notes ?? "",
        url: input.url ?? null,
        tags: normalizeTags(input.tags ?? [], await knownTags(c.var.db, userId)),
        steps: input.steps ?? [],
        dueDate: input.dueDate ?? null,
        position: (first?.value ?? 1) - 1,
      })
      .returning();
    return c.json({ task: toTask(row!) }, 201);
  })

  /** Reihenfolge der übergebenen Tasks (fremde IDs werden ignoriert). */
  .put("/order", json(z.object({ ids: z.array(z.string()).max(5000) })), async (c) => {
    const own = new Set((await listTasks(c.var.db, c.var.user.id)).map((t) => t.id));
    const updates = c.req
      .valid("json")
      .ids.filter((id) => own.has(id))
      .map((id, position) => c.var.db.update(tasks).set({ position }).where(eq(tasks.id, id)));
    if (updates.length) await c.var.db.batch(updates as [(typeof updates)[0], ...typeof updates]);
    return c.body(null, 204);
  })

  /** Tag bei allen Tasks umbenennen; heisst der neue Name wie ein bestehender Tag, werden beide zusammengeführt. */
  .post("/tags/rename", json(z.object({ from: tag, to: tag })), async (c) => {
    const { from, to } = c.req.valid("json");
    const known = (await knownTags(c.var.db, c.var.user.id)).filter((t) => !sameTag(t, from));
    const [target] = normalizeTags([to], known);
    if (!target) return c.json({ error: "invalid_input" }, 400);
    await rewriteTags(c.var.db, c.var.user.id, (tags) =>
      normalizeTags(tags.map((t) => (sameTag(t, from) ? target : t))),
    );
    return c.json({ tag: target });
  })

  .post("/tags/delete", json(z.object({ name: tag })), async (c) => {
    const { name } = c.req.valid("json");
    await rewriteTags(c.var.db, c.var.user.id, (tags) => tags.filter((t) => !sameTag(t, name)));
    return c.body(null, 204);
  })

  .patch("/:id", json(taskPatch), async (c) => {
    const task = await ownedTask(c.var.db, c.var.user.id, c.req.param("id"));
    if (!task) return c.json({ error: "not_found" }, 404);
    const { done, tags, ...rest } = c.req.valid("json");
    const [row] = await c.var.db
      .update(tasks)
      .set({
        ...rest,
        ...(tags ? { tags: normalizeTags(tags, await knownTags(c.var.db, c.var.user.id)) } : {}),
        // Erneutes Abhaken behält den ersten Zeitpunkt
        ...(done === undefined ? {} : { doneAt: done ? (task.doneAt ?? new Date()) : null }),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, task.id))
      .returning();
    return c.json({ task: toTask(row!) });
  })

  .delete("/:id", async (c) => {
    const task = await ownedTask(c.var.db, c.var.user.id, c.req.param("id"));
    if (!task) return c.json({ error: "not_found" }, 404);
    await c.var.db.delete(tasks).where(eq(tasks.id, task.id));
    return c.body(null, 204);
  });
