import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "./db/schema";

export type Env = {
  DB: D1Database;
  /** Basis-URL für Links in E-Mails, z. B. https://home.vti.earth (lokal über .dev.vars). */
  APP_URL: string;
  MAIL_FROM: string;
  /** Ohne Key werden E-Mails nur in die Konsole geschrieben (lokale Entwicklung). */
  RESEND_API_KEY?: string;
  /** Schlüssel für gespeicherte OAuth-Tokens (32 Byte, Base64). Ohne ihn ist Zettel nicht verfügbar. */
  TOKEN_KEY?: string;
};

export type Db = DrizzleD1Database<typeof schema>;
export type User = typeof schema.users.$inferSelect;

export type AppEnv = {
  Bindings: Env;
  Variables: { db: Db; user: User; sessionId: string };
};
