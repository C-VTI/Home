import { and, asc, eq, max } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { type Page, slugify } from "../../shared/widgets";
import { pages } from "../db/schema";
import type { AppEnv, Db } from "../env";
import { requireUser } from "../lib/session";
import { json } from "../lib/validate";

const pageInput = z.object({ name: z.string().trim().min(1).max(40) });

const toPage = ({ id, name, slug }: typeof pages.$inferSelect): Page => ({ id, name, slug });

async function listPages(db: Db, userId: string) {
  return db.select().from(pages).where(eq(pages.userId, userId)).orderBy(asc(pages.position));
}

/** Slug aus dem Namen, eindeutig pro Benutzer ("work", "work-2", …). */
async function uniqueSlug(db: Db, userId: string, name: string, exceptId?: string) {
  const taken = new Set(
    (await listPages(db, userId)).filter((p) => p.id !== exceptId).map((p) => p.slug),
  );
  const base = slugify(name);
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

/** Jeder Benutzer hat mindestens eine Seite; neue Konten bekommen sie beim ersten Laden. */
export async function ensurePages(db: Db, userId: string) {
  const rows = await listPages(db, userId);
  if (rows.length) return rows;
  return db
    .insert(pages)
    .values({ id: crypto.randomUUID(), userId, name: "Home", slug: "home", position: 0 })
    .onConflictDoNothing()
    .returning()
    .then((r) => (r.length ? r : listPages(db, userId)));
}

export async function ownedPage(db: Db, userId: string, id: string) {
  return db
    .select()
    .from(pages)
    .where(and(eq(pages.id, id), eq(pages.userId, userId)))
    .get();
}

export const pageRoutes = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => {
    const rows = await ensurePages(c.var.db, c.var.user.id);
    return c.json({ pages: rows.map(toPage) });
  })

  .post("/", json(pageInput), async (c) => {
    const { name } = c.req.valid("json");
    const userId = c.var.user.id;
    const last = await c.var.db
      .select({ value: max(pages.position) })
      .from(pages)
      .where(eq(pages.userId, userId))
      .get();
    const [row] = await c.var.db
      .insert(pages)
      .values({
        id: crypto.randomUUID(),
        userId,
        name,
        slug: await uniqueSlug(c.var.db, userId, name),
        position: (last?.value ?? -1) + 1,
      })
      .returning();
    return c.json({ page: toPage(row!) }, 201);
  })

  .put("/order", json(z.object({ ids: z.array(z.string()).max(100) })), async (c) => {
    const own = new Set((await listPages(c.var.db, c.var.user.id)).map((p) => p.id));
    const updates = c.req
      .valid("json")
      .ids.filter((id) => own.has(id))
      .map((id, position) => c.var.db.update(pages).set({ position }).where(eq(pages.id, id)));
    if (updates.length) await c.var.db.batch(updates as [(typeof updates)[0], ...typeof updates]);
    return c.body(null, 204);
  })

  /** Umbenennen ändert auch den Slug – ein gesetztes Lesezeichen muss dann angepasst werden. */
  .patch("/:id", json(pageInput), async (c) => {
    const page = await ownedPage(c.var.db, c.var.user.id, c.req.param("id"));
    if (!page) return c.json({ error: "not_found" }, 404);
    const { name } = c.req.valid("json");
    const [row] = await c.var.db
      .update(pages)
      .set({ name, slug: await uniqueSlug(c.var.db, c.var.user.id, name, page.id) })
      .where(eq(pages.id, page.id))
      .returning();
    return c.json({ page: toPage(row!) });
  })

  /** Löscht die Seite samt Widgets (Cascade). Die letzte Seite bleibt. */
  .delete("/:id", async (c) => {
    const all = await listPages(c.var.db, c.var.user.id);
    const page = all.find((p) => p.id === c.req.param("id"));
    if (!page) return c.json({ error: "not_found" }, 404);
    if (all.length === 1) return c.json({ error: "last_page" }, 409);
    await c.var.db.delete(pages).where(eq(pages.id, page.id));
    return c.body(null, 204);
  });
