import { zValidator } from "@hono/zod-validator";
import { and, eq, ne } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { sessions, users } from "../db/schema";
import type { AppEnv, User } from "../env";
import { DUMMY_HASH, hashPassword, verifyPassword } from "../lib/crypto";
import {
  consumeEmailToken,
  createEmailToken,
  resetMail,
  sendMail,
  verificationMail,
} from "../lib/email";
import { allow } from "../lib/rateLimit";
import { createSession, destroySession, requireUser } from "../lib/session";

/*
 * Ablauf:
 * - Registrieren: nur E-Mail-Adresse → Link per Mail → Passwort setzen → angemeldet.
 *   Das Passwort wird erst mit dem Link gesetzt. So kann niemand eine fremde Adresse
 *   mit einem eigenen Passwort registrieren.
 * - Passwort vergessen: gleicher Ablauf mit einem Reset-Link.
 * - Registrierung und "Passwort vergessen" antworten immer gleich, damit man nicht
 *   herausfindet, welche Adressen ein Konto haben.
 */

const email = z
  .email()
  .max(254)
  .transform((v) => v.trim().toLowerCase());
const password = z.string().min(8).max(128);
const token = z.string().min(20).max(100);

/** Ungültige Eingaben einheitlich als { error: "invalid_input" } beantworten. */
const json = <T extends z.ZodType>(schema: T) =>
  zValidator("json", schema, (result, c) => {
    if (!result.success) return c.json({ error: "invalid_input" }, 400);
  });

const publicUser = (u: User) => ({ id: u.id, email: u.email, theme: u.theme });
const clientIp = (c: { req: { header: (name: string) => string | undefined } }) =>
  c.req.header("CF-Connecting-IP") ?? "local";

const HOUR = 60 * 60;

export const auth = new Hono<AppEnv>()
  .post("/register", json(z.object({ email })), async (c) => {
    const input = c.req.valid("json");
    const ipOk = await allow(c.var.db, `register-ip:${clientIp(c)}`, 10, HOUR);
    const emailOk = await allow(c.var.db, `register:${input.email}`, 3, HOUR);
    if (!ipOk || !emailOk) return c.json({ error: "rate_limited" }, 429);

    const existing = await c.var.db.select().from(users).where(eq(users.email, input.email)).get();
    if (existing?.emailVerifiedAt) {
      // Konto gibt es schon: Link zum Zurücksetzen schicken, falls das Passwort vergessen ging.
      const t = await createEmailToken(c.var.db, existing.id, "reset");
      const mail = resetMail(`${c.env.APP_URL}/reset?token=${t}`);
      await sendMail(c.env, existing.email, mail.subject, mail.text);
    } else {
      const userId = existing?.id ?? crypto.randomUUID();
      if (!existing) await c.var.db.insert(users).values({ id: userId, email: input.email });
      const t = await createEmailToken(c.var.db, userId, "verify");
      const mail = verificationMail(`${c.env.APP_URL}/verify?token=${t}`);
      await sendMail(c.env, input.email, mail.subject, mail.text);
    }
    return c.json({ ok: true }, 202);
  })

  .post("/forgot", json(z.object({ email })), async (c) => {
    const input = c.req.valid("json");
    const ipOk = await allow(c.var.db, `forgot-ip:${clientIp(c)}`, 10, HOUR);
    const emailOk = await allow(c.var.db, `forgot:${input.email}`, 3, HOUR);
    if (!ipOk || !emailOk) return c.json({ error: "rate_limited" }, 429);

    const user = await c.var.db.select().from(users).where(eq(users.email, input.email)).get();
    if (user) {
      const t = await createEmailToken(c.var.db, user.id, "reset");
      const mail = resetMail(`${c.env.APP_URL}/reset?token=${t}`);
      await sendMail(c.env, user.email, mail.subject, mail.text);
    }
    return c.json({ ok: true }, 202);
  })

  /**
   * Passwort über einen Link aus der E-Mail setzen (Bestätigung oder Reset).
   * Bestätigt die Adresse, meldet alle anderen Geräte ab und auf diesem Gerät an.
   */
  .post(
    "/set-password",
    json(z.object({ token, password, purpose: z.enum(["verify", "reset"]) })),
    async (c) => {
      const input = c.req.valid("json");
      const userId = await consumeEmailToken(c.var.db, input.token, input.purpose);
      if (!userId) return c.json({ error: "invalid_token" }, 400);

      const [user] = await c.var.db
        .update(users)
        .set({ passwordHash: await hashPassword(input.password), emailVerifiedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      await c.var.db.delete(sessions).where(eq(sessions.userId, userId));
      await createSession(c, userId);
      return c.json({ user: publicUser(user!) });
    },
  )

  .post("/login", json(z.object({ email, password: z.string().max(128) })), async (c) => {
    const input = c.req.valid("json");
    const ipOk = await allow(c.var.db, `login-ip:${clientIp(c)}`, 30, 15 * 60);
    const emailOk = await allow(c.var.db, `login:${input.email}`, 10, 15 * 60);
    if (!ipOk || !emailOk) return c.json({ error: "rate_limited" }, 429);

    const user = await c.var.db.select().from(users).where(eq(users.email, input.email)).get();
    // Auch ohne Konto gleich viel rechnen, damit die Antwortzeit nichts verrät.
    const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user?.passwordHash || !valid) return c.json({ error: "invalid_credentials" }, 401);

    await createSession(c, user.id);
    return c.json({ user: publicUser(user) });
  })

  .post("/logout", async (c) => {
    await destroySession(c);
    return c.body(null, 204);
  })

  .get("/me", requireUser, (c) => c.json({ user: publicUser(c.var.user) }))

  /** Passwort ändern. Andere Geräte werden abgemeldet, dieses bleibt angemeldet. */
  .post(
    "/change-password",
    requireUser,
    json(z.object({ currentPassword: z.string().max(128), newPassword: password })),
    async (c) => {
      const input = c.req.valid("json");
      const user = c.var.user;
      if (!(await verifyPassword(input.currentPassword, user.passwordHash ?? DUMMY_HASH)))
        return c.json({ error: "invalid_credentials" }, 401);

      await c.var.db
        .update(users)
        .set({ passwordHash: await hashPassword(input.newPassword) })
        .where(eq(users.id, user.id));
      await c.var.db
        .delete(sessions)
        .where(and(eq(sessions.userId, user.id), ne(sessions.id, c.var.sessionId)));
      return c.body(null, 204);
    },
  )

  /** Konto löschen – inklusive aller Widgets, Bookmarks und Sitzungen (Cascade). */
  .post(
    "/delete-account",
    requireUser,
    json(z.object({ password: z.string().max(128) })),
    async (c) => {
      const user = c.var.user;
      if (!(await verifyPassword(c.req.valid("json").password, user.passwordHash ?? DUMMY_HASH)))
        return c.json({ error: "invalid_credentials" }, 401);

      await c.var.db.delete(users).where(eq(users.id, user.id));
      await destroySession(c);
      return c.body(null, 204);
    },
  );
