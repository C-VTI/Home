import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";

export type Env = {
  DB: D1Database;
  RESEND_API_KEY?: string;
};

export const app = new Hono<{ Bindings: Env }>().basePath("/api");

app.get("/health", async (c) => {
  const db = drizzle(c.env.DB);
  const row = await db.get<{ ok: number }>(sql`select 1 as ok`);
  return c.json({ ok: true, db: row?.ok === 1 });
});
