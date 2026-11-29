import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey();
const createdAt = () =>
  integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`);

/** Ein Benutzerkonto. Die E-Mail-Adresse ist der Benutzername. */
export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  /** Format: pbkdf2$<iterationen>$<salt-base64>$<hash-base64>. null, bis das Passwort über den Bestätigungslink gesetzt ist. */
  passwordHash: text("password_hash"),
  emailVerifiedAt: integer("email_verified_at", { mode: "timestamp" }),
  theme: text("theme", { enum: ["light", "dark", "terminal"] }).notNull().default("dark"),
  /** Schlüssel des Hintergrundbilds in R2; null = kein eigenes Bild. */
  backgroundKey: text("background_key"),
  createdAt: createdAt(),
});

/** Angemeldete Sitzung. Im Cookie steht ein Zufalls-Token, hier nur dessen SHA-256-Hash. */
export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Einmal-Links per E-Mail (Adresse bestätigen, Passwort zurücksetzen). Gespeichert wird nur der Hash. */
export const emailTokens = sqliteTable("email_tokens", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["verify", "reset"] }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

export const widgetTypes = ["bookmarks", "notes", "weather", "news", "search"] as const;
export type WidgetType = (typeof widgetTypes)[number];

/**
 * Ein Widget auf der Seite eines Benutzers. Die Reihenfolge (position) ist für alle
 * Bildschirmbreiten gleich; die Spalten ergeben sich aus der Breite.
 * config enthält die typabhängigen Einstellungen als JSON (siehe shared/widgets.ts).
 */
export const widgets = sqliteTable(
  "widgets",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type", { enum: widgetTypes }).notNull(),
    title: text("title").notNull(),
    position: integer("position").notNull(),
    /** Nur für Wetter und News; die anderen Widgets passen sich dem Inhalt an. */
    size: text("size", { enum: ["S", "M", "L"] }),
    /** Hintergrundfarbe als Hex-Wert (z. B. "#facc15"); null = Farbe des Themes. */
    color: text("color"),
    /** Deckkraft des Widget-Hintergrunds in Prozent (0–100). */
    opacity: integer("opacity").notNull().default(85),
    config: text("config", { mode: "json" }).notNull().default(sql`'{}'`),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("widgets_user_idx").on(t.userId, t.position)],
);

/** Ein Bookmark in einem Bookmark-Widget. */
export const bookmarks = sqliteTable(
  "bookmarks",
  {
    id: id(),
    widgetId: text("widget_id")
      .notNull()
      .references(() => widgets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url").notNull(),
    /** null = Favicon der Website, sonst ein Bibliotheks-Icon, z. B. "lucide:router". */
    icon: text("icon"),
    position: integer("position").notNull(),
  },
  (t) => [index("bookmarks_widget_idx").on(t.widgetId, t.position)],
);

/** Zwischenspeicher für RSS/Atom-Feeds, von allen Benutzern geteilt. */
export const feedCache = sqliteTable("feed_cache", {
  url: text("url").primaryKey(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" }).notNull(),
  items: text("items", { mode: "json" }).notNull(),
});

/** Zähler für Rate-Limiting (Login, Registrierung, Passwort-Reset). */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: integer("window_start", { mode: "timestamp" }).notNull(),
  count: integer("count").notNull(),
});
