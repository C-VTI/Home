import { and, asc, eq, inArray, max } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  type Bookmark,
  sizedTypes,
  type Widget,
  widgetDefaults,
  widgetTypes,
  type WidgetType,
} from "../../shared/widgets";
import { climateHours } from "../../shared/climate";
import { bookmarks, widgets } from "../db/schema";
import type { AppEnv, Db } from "../env";
import { runBatch } from "../lib/batch";
import { requireUser } from "../lib/session";
import { json } from "../lib/validate";
import { ownedPage } from "./pages";

const httpUrl = z.url({ protocol: /^https?$/ }).max(2000);

/** Erlaubte Einstellungen pro Widget-Typ. */
export const configSchemas: { [K in WidgetType]: z.ZodType } = {
  bookmarks: z.object({}),
  notes: z.object({ text: z.string().max(20_000) }),
  weather: z.object({
    place: z.string().max(200).nullable(),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
  }),
  news: z.object({ feedUrl: httpUrl }),
  calendar: z.object({
    url: z.url({ protocol: /^(https?|webcal)$/ }).max(2000),
    count: z.number().int().min(1).max(30),
  }),
  tasks: z.object({
    tags: z.array(z.string().trim().min(1).max(30)).max(20),
    count: z.number().int().min(1).max(50),
  }),
  birthdays: z.object({
    text: z.string().max(20_000),
    days: z.number().int().min(1).max(365),
  }),
  climate: z.object({
    sensorId: z.string().max(64).nullable(),
    hours: z.union(climateHours.map((h) => z.literal(h))),
  }),
  zettel: z.object({ listId: z.string().max(64).nullable() }),
};

const widgetPatch = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  size: z.enum(["S", "M", "L"]).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable()
    .optional(),
  opacity: z.number().int().min(0).max(100).optional(),
  config: z.unknown().optional(),
});

export const bookmarkInput = z.object({
  title: z.string().trim().min(1).max(100),
  url: httpUrl,
  icon: z
    .string()
    .regex(/^(dashboard|lucide):[a-z0-9-]{1,80}$/)
    .nullable()
    .optional(),
});

const order = z.object({ ids: z.array(z.string()).max(500) });

type WidgetRow = typeof widgets.$inferSelect;

function toWidget(row: WidgetRow, items?: Bookmark[]): Widget {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    position: row.position,
    size: row.size,
    color: row.color,
    opacity: row.opacity,
    config: row.config,
    bookmarks: row.type === "bookmarks" ? (items ?? []) : undefined,
  } as Widget;
}

async function ownedWidget(db: Db, userId: string, id: string) {
  return db
    .select()
    .from(widgets)
    .where(and(eq(widgets.id, id), eq(widgets.userId, userId)))
    .get();
}

async function ownedBookmark(db: Db, userId: string, id: string) {
  const row = await db
    .select({ bookmark: bookmarks })
    .from(bookmarks)
    .innerJoin(widgets, eq(widgets.id, bookmarks.widgetId))
    .where(and(eq(bookmarks.id, id), eq(widgets.userId, userId)))
    .get();
  return row?.bookmark;
}

/** Setzt die Reihenfolge gemäss der übergebenen ID-Liste (fremde IDs werden ignoriert). */
async function reorder(db: Db, table: typeof widgets | typeof bookmarks, ids: string[], allowed: Set<string>) {
  const updates = ids
    .filter((id) => allowed.has(id))
    .map((id, position) => db.update(table).set({ position }).where(eq(table.id, id)));
  await runBatch(db, updates);
}

export const widgetRoutes = new Hono<AppEnv>()
  .use(requireUser)

  /** Alle Widgets einer Seite (?page=<id>) inkl. Bookmarks, sortiert. */
  .get("/", async (c) => {
    const page = await ownedPage(c.var.db, c.var.user.id, c.req.query("page") ?? "");
    if (!page) return c.json({ error: "not_found" }, 404);
    const rows = await c.var.db
      .select()
      .from(widgets)
      .where(eq(widgets.pageId, page.id))
      .orderBy(asc(widgets.position));
    const ids = rows.filter((w) => w.type === "bookmarks").map((w) => w.id);
    const items = ids.length
      ? await c.var.db
          .select()
          .from(bookmarks)
          .where(inArray(bookmarks.widgetId, ids))
          .orderBy(asc(bookmarks.position))
      : [];
    return c.json({
      widgets: rows.map((w) =>
        toWidget(
          w,
          items
            .filter((b) => b.widgetId === w.id)
            .map(({ id, title, url, icon }) => ({ id, title, url, icon })),
        ),
      ),
    });
  })

  .post("/", json(z.object({ type: z.enum(widgetTypes), pageId: z.string() })), async (c) => {
    const { type, pageId } = c.req.valid("json");
    const page = await ownedPage(c.var.db, c.var.user.id, pageId);
    if (!page) return c.json({ error: "not_found" }, 404);
    const last = await c.var.db
      .select({ value: max(widgets.position) })
      .from(widgets)
      .where(eq(widgets.pageId, page.id))
      .get();
    const [row] = await c.var.db
      .insert(widgets)
      .values({
        id: crypto.randomUUID(),
        userId: c.var.user.id,
        pageId: page.id,
        type,
        title: widgetDefaults[type].title,
        position: (last?.value ?? -1) + 1,
        size: sizedTypes.includes(type) ? "M" : null,
        config: widgetDefaults[type].config,
      })
      .returning();
    return c.json({ widget: toWidget(row!) }, 201);
  })

  .put("/order", json(order), async (c) => {
    const own = await c.var.db
      .select({ id: widgets.id })
      .from(widgets)
      .where(eq(widgets.userId, c.var.user.id));
    await reorder(c.var.db, widgets, c.req.valid("json").ids, new Set(own.map((w) => w.id)));
    return c.body(null, 204);
  })

  .patch("/:id", json(widgetPatch), async (c) => {
    const widget = await ownedWidget(c.var.db, c.var.user.id, c.req.param("id"));
    if (!widget) return c.json({ error: "not_found" }, 404);

    const { config, size, ...rest } = c.req.valid("json");
    const parsedConfig = config === undefined ? undefined : configSchemas[widget.type].safeParse(config);
    if (parsedConfig && !parsedConfig.success) return c.json({ error: "invalid_input" }, 400);

    const [row] = await c.var.db
      .update(widgets)
      .set({
        ...rest,
        ...(size && sizedTypes.includes(widget.type) ? { size } : {}),
        ...(parsedConfig ? { config: parsedConfig.data } : {}),
        updatedAt: new Date(),
      })
      .where(eq(widgets.id, widget.id))
      .returning();
    return c.json({ widget: toWidget(row!) });
  })

  /** Widget auf eine andere Seite verschieben; es landet dort zuletzt (Bookmarks wandern mit). */
  .post("/:id/move", json(z.object({ pageId: z.string() })), async (c) => {
    const widget = await ownedWidget(c.var.db, c.var.user.id, c.req.param("id"));
    const page = await ownedPage(c.var.db, c.var.user.id, c.req.valid("json").pageId);
    if (!widget || !page) return c.json({ error: "not_found" }, 404);
    const last = await c.var.db
      .select({ value: max(widgets.position) })
      .from(widgets)
      .where(eq(widgets.pageId, page.id))
      .get();
    const [row] = await c.var.db
      .update(widgets)
      .set({ pageId: page.id, position: (last?.value ?? -1) + 1, updatedAt: new Date() })
      .where(eq(widgets.id, widget.id))
      .returning();
    return c.json({ widget: toWidget(row!) });
  })

  .delete("/:id", async (c) => {
    const widget = await ownedWidget(c.var.db, c.var.user.id, c.req.param("id"));
    if (!widget) return c.json({ error: "not_found" }, 404);
    await c.var.db.delete(widgets).where(eq(widgets.id, widget.id));
    return c.body(null, 204);
  })

  // ── Bookmarks ──────────────────────────────────────────────

  .post("/:id/bookmarks", json(bookmarkInput), async (c) => {
    const widget = await ownedWidget(c.var.db, c.var.user.id, c.req.param("id"));
    if (!widget || widget.type !== "bookmarks") return c.json({ error: "not_found" }, 404);

    const last = await c.var.db
      .select({ value: max(bookmarks.position) })
      .from(bookmarks)
      .where(eq(bookmarks.widgetId, widget.id))
      .get();
    const input = c.req.valid("json");
    const [row] = await c.var.db
      .insert(bookmarks)
      .values({
        id: crypto.randomUUID(),
        widgetId: widget.id,
        title: input.title,
        url: input.url,
        icon: input.icon ?? null,
        position: (last?.value ?? -1) + 1,
      })
      .returning();
    const { id, title, url, icon } = row!;
    return c.json({ bookmark: { id, title, url, icon } }, 201);
  })

  .put("/:id/bookmarks/order", json(order), async (c) => {
    const widget = await ownedWidget(c.var.db, c.var.user.id, c.req.param("id"));
    if (!widget) return c.json({ error: "not_found" }, 404);
    const own = await c.var.db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(eq(bookmarks.widgetId, widget.id));
    await reorder(c.var.db, bookmarks, c.req.valid("json").ids, new Set(own.map((b) => b.id)));
    return c.body(null, 204);
  })

  .patch("/bookmarks/:bid", json(bookmarkInput.partial()), async (c) => {
    const bookmark = await ownedBookmark(c.var.db, c.var.user.id, c.req.param("bid"));
    if (!bookmark) return c.json({ error: "not_found" }, 404);
    const [row] = await c.var.db
      .update(bookmarks)
      .set(c.req.valid("json"))
      .where(eq(bookmarks.id, bookmark.id))
      .returning();
    const { id, title, url, icon } = row!;
    return c.json({ bookmark: { id, title, url, icon } });
  })

  .delete("/bookmarks/:bid", async (c) => {
    const bookmark = await ownedBookmark(c.var.db, c.var.user.id, c.req.param("bid"));
    if (!bookmark) return c.json({ error: "not_found" }, 404);
    await c.var.db.delete(bookmarks).where(eq(bookmarks.id, bookmark.id));
    return c.body(null, 204);
  });
