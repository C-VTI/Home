import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { ZettelItem, ZettelList, ZettelStatus } from "../../shared/zettel";
import { zettelConnections } from "../db/schema";
import type { AppEnv } from "../env";
import { randomToken } from "../lib/crypto";
import { McpToolError } from "../lib/mcp";
import { allow } from "../lib/rateLimit";
import { requireUser } from "../lib/session";
import { json } from "../lib/validate";
import { authorizeUrl, callZettel, connect, disconnect, registerClient, ZettelDisconnected } from "../lib/zettel";

/** Merkt sich die laufende Anmeldung bis zum Callback (state, PKCE-Verifier). */
const LOGIN_COOKIE = "zettel_login";
const LOGIN_PATH = "/api/zettel";
const loginSchema = z.object({
  userId: z.string(),
  clientId: z.string(),
  state: z.string(),
  verifier: z.string(),
});

// Nur die Felder, die Home braucht. Zettel ist noch eine Vorschau: Fehlende Nebensachen sind kein Fehler.
const overviewSchema = z.object({
  lists: z.array(
    z.object({ id: z.string(), title: z.string(), kind: z.string(), open: z.number().catch(0) }),
  ),
});
const text = z.string().catch("");
const listSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      quantity: z.union([z.string(), z.number()]).catch(""),
      unit: text,
      note: text,
      category: text,
      done: z.boolean().catch(false),
    }),
  ),
});

function failure(c: Context<AppEnv>, err: unknown) {
  if (err instanceof ZettelDisconnected) return c.json({ error: "zettel_disconnected" }, 409);
  if (err instanceof McpToolError && /^no list with id/i.test(err.message)) return c.json({ error: "not_found" }, 404);
  console.warn(`Zettel: ${err}`);
  return c.json({ error: "zettel_unavailable" }, 502);
}

export const zettelRoutes = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => {
    const row = await c.var.db
      .select({ userId: zettelConnections.userId })
      .from(zettelConnections)
      .where(eq(zettelConnections.userId, c.var.user.id))
      .get();
    return c.json({ connected: !!row } satisfies ZettelStatus);
  })

  /** Startet die Anmeldung; der Browser öffnet danach die zurückgegebene Adresse. */
  .post("/connect", async (c) => {
    if (!c.env.TOKEN_KEY) {
      console.error("TOKEN_KEY is not set");
      return c.json({ error: "zettel_unavailable" }, 503);
    }
    if (!(await allow(c.var.db, `zettel:${c.var.user.id}`, 10, 3600))) return c.json({ error: "rate_limited" }, 429);
    try {
      const login = {
        userId: c.var.user.id,
        clientId: await registerClient(c.env),
        state: randomToken(),
        verifier: randomToken(),
      };
      setCookie(c, LOGIN_COOKIE, JSON.stringify(login), {
        httpOnly: true,
        secure: c.env.APP_URL.startsWith("https://"),
        sameSite: "Lax",
        path: LOGIN_PATH,
        maxAge: 10 * 60,
      });
      return c.json({ url: await authorizeUrl(c.env, login) });
    } catch (err) {
      return failure(c, err);
    }
  })

  /** Hierhin leitet Zettel nach der Anmeldung zurück. */
  .get("/callback", async (c) => {
    const cookie = getCookie(c, LOGIN_COOKIE);
    deleteCookie(c, LOGIN_COOKIE, { path: LOGIN_PATH });
    const done = (result: "connected" | "failed") => c.redirect(`${c.env.APP_URL}/?zettel=${result}`);
    try {
      const login = loginSchema.parse(JSON.parse(cookie ?? "null"));
      const { code, state } = c.req.query();
      if (!code || state !== login.state || login.userId !== c.var.user.id) return done("failed");
      await connect(c.var.db, c.env, c.var.user.id, { ...login, code });
      return done("connected");
    } catch (err) {
      console.warn(`Zettel callback: ${err}`);
      return done("failed");
    }
  })

  .delete("/", async (c) => {
    await disconnect(c.var.db, c.env, c.var.user.id);
    return c.body(null, 204);
  })

  /** Einkaufslisten zur Auswahl im Widget (ohne Checklisten). */
  .get("/lists", async (c) => {
    try {
      const { lists } = overviewSchema.parse(await callZettel(c.var.db, c.env, c.var.user.id, "get_overview"));
      return c.json({
        lists: lists
          .filter((l) => l.kind === "shopping")
          .map(({ id, title, open }): ZettelList => ({ id, title, open })),
      });
    } catch (err) {
      return failure(c, err);
    }
  })

  /** Offene Artikel einer Liste, in der Reihenfolge von Zettel (nach Abteilung). */
  .get("/lists/:id", async (c) => {
    try {
      const { items } = listSchema.parse(
        await callZettel(c.var.db, c.env, c.var.user.id, "show_list", { listId: c.req.param("id") }),
      );
      return c.json({
        items: items
          .filter((i) => !i.done)
          .map(
            ({ id, name, quantity, unit, note, category }): ZettelItem => ({
              id,
              name,
              amount: `${quantity} ${unit}`.trim(),
              note,
              category,
            }),
          ),
      });
    } catch (err) {
      return failure(c, err);
    }
  })

  /** Artikel abhaken (done: true) oder zurückholen. */
  .post(
    "/lists/:id/done",
    json(z.object({ itemId: z.string().min(1).max(64), done: z.boolean() })),
    async (c) => {
      const { itemId, done } = c.req.valid("json");
      try {
        await callZettel(c.var.db, c.env, c.var.user.id, "set_items_done", {
          listId: c.req.param("id"),
          itemIds: [itemId],
          done,
        });
        return c.body(null, 204);
      } catch (err) {
        return failure(c, err);
      }
    },
  );
