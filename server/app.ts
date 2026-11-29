import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import * as schema from "./db/schema";
import type { AppEnv } from "./env";
import { auth } from "./routes/auth";

export const app = new Hono<AppEnv>().basePath("/api");

app.use(async (c, next) => {
  c.set("db", drizzle(c.env.DB, { schema }));
  await next();
});

app.get("/health", async (c) => {
  const row = await c.var.db.get<{ ok: number }>(sql`select 1 as ok`);
  return c.json({ ok: true, db: row?.ok === 1 });
});

app.route("/auth", auth);

app.onError((err, c) => {
  // z. B. unlesbares JSON → 400 statt 500
  if (err instanceof HTTPException && err.status < 500)
    return c.json({ error: "invalid_input" }, err.status);
  console.error(err);
  return c.json({ error: "server_error" }, 500);
});
