import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { backgroundModes, searchEngineIds, themes, widgetTypes } from "../../shared/widgets";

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
  theme: text("theme", { enum: themes }).notNull().default("dark"),
  /** Suche in der Kopfzeile (F-SRCH-01). null = ausgeschaltet. */
  searchEngine: text("search_engine", { enum: searchEngineIds }).default("google"),
  /** Hintergrund (F-UI-02). Das eigene Bild bleibt auch bei "video" gespeichert. */
  backgroundMode: text("background_mode", { enum: backgroundModes }).notNull().default("image"),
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

/**
 * Eine Seite eines Benutzers (z. B. "Work", "Private"). Jeder Benutzer hat mindestens eine.
 * Der slug steht in der URL (?page=work), damit man eine Seite als Lesezeichen/Startseite setzen kann.
 */
export const pages = sqliteTable(
  "pages",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    position: integer("position").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("pages_user_slug_idx").on(t.userId, t.slug)],
);

/**
 * Ein Widget auf einer Seite eines Benutzers. Die Reihenfolge (position) ist für alle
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
    /**
     * In der Datenbank nullable, weil SQLite eine NOT-NULL-Spalte mit Fremdschlüssel nur per
     * Neuaufbau der Tabelle ergänzen kann – und der würde per Cascade alle Bookmarks löschen.
     * Die API setzt sie immer.
     */
    pageId: text("page_id").references(() => pages.id, { onDelete: "cascade" }),
    type: text("type", { enum: widgetTypes }).notNull(),
    title: text("title").notNull(),
    position: integer("position").notNull(),
    /** Nur für Wetter, News und Raumklima; die anderen Widgets passen sich dem Inhalt an. */
    size: text("size", { enum: ["S", "M", "L"] }),
    /** Hintergrundfarbe als Hex-Wert (z. B. "#facc15"); null = Farbe des Themes. */
    color: text("color"),
    /** Deckkraft des Widget-Hintergrunds in Prozent (0–100). */
    opacity: integer("opacity").notNull().default(85),
    config: text("config", { mode: "json" }).notNull().default(sql`'{}'`),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [
    index("widgets_user_idx").on(t.userId, t.position),
    index("widgets_page_idx").on(t.pageId, t.position),
  ],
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

/**
 * Ein Task der ToDo-Ansicht (F-TODO). Gehört dem Benutzer, nicht einer Seite: Tasks-Widgets auf
 * allen Seiten zeigen dieselben. Tags und Schritte als JSON (E-08).
 */
export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Markdown; "" = keine Notizen. */
    notes: text("notes").notNull().default(""),
    url: text("url"),
    /** ["Work", "Home"] */
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    /** [{ id, title, done }] */
    steps: text("steps", { mode: "json" })
      .$type<{ id: string; title: string; done: boolean }[]>()
      .notNull()
      .default(sql`'[]'`),
    /** "YYYY-MM-DD" (ohne Uhrzeit), null = kein Datum. */
    dueDate: text("due_date"),
    /** null = offen. Erledigte Tasks werden 3 Tage danach gelöscht. */
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    /** Für alle Tasks eines Benutzers gemeinsam; neue bekommen die kleinste (stehen oben). */
    position: integer("position").notNull(),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("tasks_user_idx").on(t.userId, t.position)],
);

/**
 * Zwischenspeicher für RSS/Atom-Feeds (items: Einträge) und Kalender (url "ics:<url>", items:
 * ICS-Text ohne vergangene Termine), von allen Benutzern geteilt.
 */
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

/**
 * Hintergrundbild eines Benutzers (F-UI-02). Wird im Browser auf max. 2560 px / 1 MB verkleinert
 * und hier als Base64 gespeichert – bei einem Bild pro Benutzer reicht D1, R2 ist nicht nötig.
 */
export const backgrounds = sqliteTable("backgrounds", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  data: text("data").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * Ein Raumsensor (F-CLIM-01), z. B. eine Oxocard. Meldet sich mit einem eigenen Schlüssel statt mit
 * einer Sitzung; gespeichert ist nur dessen SHA-256-Hash (wie bei Sitzungen).
 */
export const sensors = sqliteTable(
  "sensors",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [index("sensors_user_idx").on(t.userId)],
);

/** Eine Messung eines Sensors. Zeitpunkt setzt der Server beim Empfang; fehlende Werte sind null. */
export const climateReadings = sqliteTable(
  "climate_readings",
  {
    id: integer("id").primaryKey({ autoIncrement: false }),
    sensorId: text("sensor_id")
      .notNull()
      .references(() => sensors.id, { onDelete: "cascade" }),
    measuredAt: integer("measured_at", { mode: "timestamp" }).notNull(),
    /** ppm */
    co2: integer("co2"),
    /** °C */
    temperature: real("temperature"),
    /** % relative Feuchte */
    humidity: real("humidity"),
  },
  (t) => [index("climate_sensor_time_idx").on(t.sensorId, t.measuredAt)],
);

/**
 * Verbindung eines Benutzers zu Zettel (F-ZET-01). Die Tokens sind mit TOKEN_KEY verschlüsselt
 * (server/lib/secretBox.ts).
 */
export const zettelConnections = sqliteTable("zettel_connections", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  /** Ablauf des Access-Tokens. */
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  /** Solange erneuert eine Anfrage gerade die Tokens; andere warten. */
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});
