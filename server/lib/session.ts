import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { sessions, users } from "../db/schema";
import type { AppEnv } from "../env";
import { randomToken, sha256 } from "./crypto";

const COOKIE = "session";
/** Sitzung gilt ein Jahr und wird bei Nutzung verlängert (F-AUTH-05). */
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
/** Verlängert wird höchstens einmal pro Tag, um Schreibzugriffe zu sparen. */
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

function writeCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: c.env.APP_URL.startsWith("https://"),
    sameSite: "Lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function createSession(c: Context<AppEnv>, userId: string) {
  const token = randomToken();
  await c.var.db.insert(sessions).values({
    id: await sha256(token),
    userId,
    expiresAt: new Date(Date.now() + MAX_AGE_SECONDS * 1000),
  });
  writeCookie(c, token);
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (token) await c.var.db.delete(sessions).where(eq(sessions.id, await sha256(token)));
  deleteCookie(c, COOKIE, { path: "/" });
}

/** Lässt nur angemeldete Benutzer durch und stellt c.var.user bereit. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) return c.json({ error: "unauthorized" }, 401);

  const id = await sha256(token);
  const row = await c.var.db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .get();

  const now = Date.now();
  if (!row || row.session.expiresAt.getTime() < now) {
    if (row) await c.var.db.delete(sessions).where(eq(sessions.id, id));
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ error: "unauthorized" }, 401);
  }

  const fullExpiry = now + MAX_AGE_SECONDS * 1000;
  if (fullExpiry - row.session.expiresAt.getTime() > RENEW_AFTER_MS) {
    await c.var.db
      .update(sessions)
      .set({ expiresAt: new Date(fullExpiry) })
      .where(eq(sessions.id, id));
    writeCookie(c, token);
  }

  c.set("user", row.user);
  c.set("sessionId", id);
  await next();
});
