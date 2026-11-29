import { and, eq } from "drizzle-orm";
import { emailTokens } from "../db/schema";
import type { Db, Env } from "../env";
import { randomToken, sha256 } from "./crypto";

type Purpose = "verify" | "reset";

const TOKEN_TTL_MS: Record<Purpose, number> = {
  verify: 24 * 60 * 60 * 1000, // 24 Stunden
  reset: 60 * 60 * 1000, // 1 Stunde
};

/** Erstellt einen Einmal-Link-Token; ältere Tokens desselben Zwecks werden ungültig. */
export async function createEmailToken(db: Db, userId: string, purpose: Purpose) {
  const token = randomToken();
  await db
    .delete(emailTokens)
    .where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)));
  await db.insert(emailTokens).values({
    id: await sha256(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + TOKEN_TTL_MS[purpose]),
  });
  return token;
}

/** Löst einen Token ein (nur einmal möglich). Gibt die User-ID zurück oder null. */
export async function consumeEmailToken(db: Db, token: string, purpose: Purpose) {
  const id = await sha256(token);
  const row = await db.select().from(emailTokens).where(eq(emailTokens.id, id)).get();
  if (!row || row.purpose !== purpose) return null;
  await db.delete(emailTokens).where(eq(emailTokens.id, id));
  return row.expiresAt.getTime() < Date.now() ? null : row.userId;
}

export async function sendMail(env: Env, to: string, subject: string, text: string) {
  if (!env.RESEND_API_KEY) {
    console.log(`\n[mail] To: ${to}\n[mail] Subject: ${subject}\n${text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

export function verificationMail(link: string) {
  return {
    subject: "Confirm your email address for Home",
    text: `Welcome to Home!\n\nOpen this link to confirm your email address and choose your password (valid for 24 hours):\n\n${link}\n\nIf you didn't sign up, you can ignore this email.`,
  };
}

export function resetMail(link: string) {
  return {
    subject: "Reset your password",
    text: `Someone asked to reset the password for your Home account.\n\nOpen this link to choose a new password (valid for 1 hour):\n\n${link}\n\nIf this wasn't you, you can ignore this email.`,
  };
}
