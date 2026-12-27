import { asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { type Backup, BACKUP_APP, BACKUP_VERSION, type BackupWidget } from "../../shared/backup";
import { normalizeTags } from "../../shared/tasks";
import { backgroundModes, searchEngineIds, sizedTypes, slugify, themes, widgetTypes } from "../../shared/widgets";
import { backgrounds, bookmarks, pages, tasks, users, widgets } from "../db/schema";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { json } from "../lib/validate";
import { imageTypes, MAX_BYTES } from "./settings";
import { taskInput } from "./tasks";
import { bookmarkInput, configSchemas } from "./widgets";

/** Bild (max. 1 MB, als Base64 gut 1.3 MB) plus reichlich Platz für Inhalte. */
const MAX_BODY = 10 * 1024 * 1024;

const widgetSchema = z
  .object({
    type: z.enum(widgetTypes),
    title: z.string().trim().min(1).max(100),
    size: z.enum(["S", "M", "L"]).nullable(),
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .nullable(),
    opacity: z.number().int().min(0).max(100),
    config: z.unknown(),
    bookmarks: z.array(bookmarkInput).max(500).optional(),
  })
  .transform((w, ctx) => {
    const config = configSchemas[w.type].safeParse(w.config);
    if (!config.success) {
      ctx.addIssue({ code: "custom", message: "invalid config" });
      return z.NEVER;
    }
    return { ...w, config: config.data };
  });

const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  settings: z.object({
    theme: z.enum(themes),
    searchEngine: z.enum(searchEngineIds).nullable(),
    // Fehlt in Backups von vor den Hintergrundvideos
    backgroundMode: z.enum(backgroundModes).default("image"),
  }),
  background: z
    .object({
      contentType: z.enum(imageTypes as [string, ...string[]]),
      // atob prüft das Base64 und ist viel schneller als eine Regex (CPU-Limit 10 ms, O-02)
      data: z.string().refine((data) => {
        try {
          const bytes = atob(data).length;
          return bytes > 0 && bytes <= MAX_BYTES;
        } catch {
          return false;
        }
      }),
    })
    .nullable(),
  pages: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        widgets: z.array(widgetSchema).max(100),
      }),
    )
    .min(1)
    .max(100),
  tasks: z
    .array(
      taskInput.extend({
        notes: z.string().max(20_000),
        url: taskInput.shape.url.unwrap(),
        tags: z.array(z.string()).max(50),
        steps: taskInput.shape.steps.unwrap(),
        dueDate: taskInput.shape.dueDate.unwrap(),
        doneAt: z.iso.datetime().nullable(),
      }),
    )
    .max(5000),
});

/**
 * Fügt viele Zeilen mit wenigen Abfragen ein: Die Zeilen gehen als ein JSON-Parameter mit und werden
 * in SQLite mit json_each ausgepackt. Umgeht die Grenze von 100 Parametern pro Abfrage in D1;
 * ein Parameter darf höchstens 2 MB gross sein, daher in Stücken. sql enthält "json_each(?2)", ?1 ist die user_id.
 */
function insertRows(d1: D1Database, userId: string, rows: unknown[], sql: string) {
  const chunks: string[] = [];
  let current: string[] = [];
  let size = 0;
  for (const row of rows) {
    const text = JSON.stringify(row);
    if (current.length && size + text.length > 900_000) {
      chunks.push(`[${current.join(",")}]`);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length + 1;
  }
  if (current.length) chunks.push(`[${current.join(",")}]`);
  return chunks.map((chunk) => d1.prepare(sql).bind(userId, chunk));
}

export const backupRoutes = new Hono<AppEnv>()
  .use(requireUser)

  /** Alles des Benutzers als Datei (F-BAK-01). */
  .get("/", async (c) => {
    const db = c.var.db;
    const user = c.var.user;
    const [bg, pageRows, widgetRows, taskRows] = await Promise.all([
      db.select().from(backgrounds).where(eq(backgrounds.userId, user.id)).get(),
      db.select().from(pages).where(eq(pages.userId, user.id)).orderBy(asc(pages.position)),
      db.select().from(widgets).where(eq(widgets.userId, user.id)).orderBy(asc(widgets.position)),
      db.select().from(tasks).where(eq(tasks.userId, user.id)).orderBy(asc(tasks.position)),
    ]);
    const bookmarkIds = widgetRows.filter((w) => w.type === "bookmarks").map((w) => w.id);
    const bookmarkRows = bookmarkIds.length
      ? await db
          .select()
          .from(bookmarks)
          .where(inArray(bookmarks.widgetId, bookmarkIds))
          .orderBy(asc(bookmarks.position))
      : [];

    const backup: Backup = {
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      settings: { theme: user.theme, searchEngine: user.searchEngine, backgroundMode: user.backgroundMode },
      background: bg ? { contentType: bg.contentType, data: bg.data } : null,
      pages: pageRows.map((p) => ({
        name: p.name,
        widgets: widgetRows
          .filter((w) => w.pageId === p.id)
          .map(
            (w) =>
              ({
                type: w.type,
                title: w.title,
                size: w.size,
                color: w.color,
                opacity: w.opacity,
                config: w.config,
                ...(w.type === "bookmarks"
                  ? {
                      bookmarks: bookmarkRows
                        .filter((b) => b.widgetId === w.id)
                        .map(({ title, url, icon }) => ({ title, url, icon })),
                    }
                  : {}),
              }) as BackupWidget,
          ),
      })),
      tasks: taskRows.map((t) => ({
        title: t.title,
        notes: t.notes,
        url: t.url,
        tags: t.tags,
        steps: t.steps,
        dueDate: t.dueDate,
        doneAt: t.doneAt?.toISOString() ?? null,
      })),
    };

    const date = backup.exportedAt.slice(0, 10);
    return c.body(JSON.stringify(backup, null, 2), 200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="home-backup-${date}.json"`,
      "Cache-Control": "no-store",
    });
  })

  /**
   * Backup einspielen (F-BAK-02): ersetzt Seiten, Widgets, Bookmarks, Tasks, Einstellungen und
   * Hintergrundbild. Alles in einem Batch (= Transaktion): Schlägt etwas fehl, bleibt der alte Stand.
   */
  .post(
    "/",
    bodyLimit({ maxSize: MAX_BODY, onError: (c) => c.json({ error: "too_large" }, 413) }),
    json(backupSchema),
    async (c) => {
      const db = c.var.db;
      const userId = c.var.user.id;
      const input = c.req.valid("json");

      const pageRows: { id: string; name: string; slug: string; position: number }[] = [];
      const widgetRows: Record<string, unknown>[] = [];
      const bookmarkRows: Record<string, unknown>[] = [];
      const slugs = new Set<string>();

      input.pages.forEach((page, pagePosition) => {
        const base = slugify(page.name);
        let slug = base;
        for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
        slugs.add(slug);
        const pageId = crypto.randomUUID();
        pageRows.push({ id: pageId, name: page.name, slug, position: pagePosition });

        page.widgets.forEach((w, position) => {
          const id = crypto.randomUUID();
          const sized = sizedTypes.includes(w.type);
          widgetRows.push({
            id,
            pageId,
            type: w.type,
            title: w.title,
            position,
            size: sized ? (w.size ?? "M") : null,
            color: w.color,
            opacity: w.opacity,
            config: w.config,
          });
          if (w.type === "bookmarks")
            (w.bookmarks ?? []).forEach((b, i) =>
              bookmarkRows.push({
                id: crypto.randomUUID(),
                widgetId: id,
                title: b.title,
                url: b.url,
                icon: b.icon ?? null,
                position: i,
              }),
            );
        });
      });

      const taskRows = input.tasks.map((t, position) => ({
        id: crypto.randomUUID(),
        title: t.title,
        notes: t.notes,
        url: t.url,
        tags: normalizeTags(t.tags),
        steps: t.steps,
        dueDate: t.dueDate,
        doneAt: t.doneAt ? Date.parse(t.doneAt) : null,
        position,
      }));

      // Direkt über D1: Drizzles Batch bindet bei rohem SQL keine Parameter.
      const d1 = c.env.DB;
      const stmt = (query: { toSQL(): { sql: string; params: unknown[] } }) => {
        const { sql, params } = query.toSQL();
        return d1.prepare(sql).bind(...params);
      };
      await d1.batch([
        stmt(db.delete(widgets).where(eq(widgets.userId, userId))),
        stmt(db.delete(pages).where(eq(pages.userId, userId))),
        stmt(db.delete(tasks).where(eq(tasks.userId, userId))),
        ...insertRows(d1, userId, pageRows, `
          insert into pages (id, user_id, name, slug, position)
          select value ->> 'id', ?1, value ->> 'name', value ->> 'slug', value ->> 'position'
          from json_each(?2)`),
        ...insertRows(d1, userId, widgetRows, `
          insert into widgets (id, user_id, page_id, type, title, position, size, color, opacity, config)
          select value ->> 'id', ?1, value ->> 'pageId', value ->> 'type', value ->> 'title',
            value ->> 'position', value ->> 'size', value ->> 'color', value ->> 'opacity', value -> 'config'
          from json_each(?2)`),
        ...insertRows(d1, userId, bookmarkRows, `
          insert into bookmarks (id, widget_id, title, url, icon, position)
          select value ->> 'id', value ->> 'widgetId', value ->> 'title', value ->> 'url', value ->> 'icon',
            value ->> 'position'
          from json_each(?2)`),
        ...insertRows(d1, userId, taskRows, `
          insert into tasks (id, user_id, title, notes, url, tags, steps, due_date, done_at, position)
          select value ->> 'id', ?1, value ->> 'title', value ->> 'notes', value ->> 'url',
            value -> 'tags', value -> 'steps', value ->> 'dueDate', value ->> 'doneAt', value ->> 'position'
          from json_each(?2)`),
        stmt(db.update(users).set(input.settings).where(eq(users.id, userId))),
        input.background
          ? stmt(
              db
                .insert(backgrounds)
                .values({ userId, ...input.background, updatedAt: new Date() })
                .onConflictDoUpdate({
                  target: backgrounds.userId,
                  set: { ...input.background, updatedAt: new Date() },
                }),
            )
          : stmt(db.delete(backgrounds).where(eq(backgrounds.userId, userId))),
      ]);
      return c.body(null, 204);
    },
  );
