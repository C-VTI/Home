/** Typen für Widgets, gemeinsam für Frontend und API. */
import type { ClimateHours } from "./climate";

export const widgetTypes = ["bookmarks", "notes", "weather", "news", "calendar", "tasks", "birthdays", "climate", "zettel"] as const;
export type WidgetType = (typeof widgetTypes)[number];

/** Einstellungen pro Widget-Typ (Spalte widgets.config). */
export type WidgetConfig = {
  bookmarks: Record<string, never>;
  notes: { text: string };
  weather: { place: string | null; latitude: number | null; longitude: number | null };
  news: { feedUrl: string };
  /** url: ICS-Adresse (https:// oder webcal://), leer = noch nicht eingerichtet. count: Anzahl Termine. */
  calendar: { url: string; count: number };
  /** tags: nur Tasks mit einem dieser Tags ("oder"), leer = alle offenen. count: Anzahl Tasks. */
  tasks: { tags: string[]; count: number };
  /** text: eine Person pro Zeile, "Name;Geburtstag;Jahrestag" (F-BDAY-01). days: Zeitraum in Tagen. */
  birthdays: { text: string; days: number };
  /** sensorId: null = noch keiner gewählt. hours: angezeigter Zeitraum (F-CLIM-03). */
  climate: { sensorId: string | null; hours: ClimateHours };
  /** listId: Einkaufsliste in Zettel, null = noch keine gewählt (F-ZET-02). */
  zettel: { listId: string | null };
};

export const widgetDefaults: { [K in WidgetType]: { title: string; config: WidgetConfig[K] } } = {
  bookmarks: { title: "Bookmarks", config: {} },
  notes: { title: "Notes", config: { text: "" } },
  weather: { title: "Weather", config: { place: null, latitude: null, longitude: null } },
  news: { title: "News", config: { feedUrl: "https://www.srf.ch/news/bnf/rss/1646" } },
  calendar: { title: "Calendar", config: { url: "", count: 5 } },
  tasks: { title: "Tasks", config: { tags: [], count: 8 } },
  birthdays: { title: "Birthdays", config: { text: "", days: 7 } },
  climate: { title: "Room climate", config: { sensorId: null, hours: 24 } },
  zettel: { title: "Shopping list", config: { listId: null } },
};

/** Nur diese Typen haben eine wählbare Grösse; die anderen passen sich dem Inhalt an. */
export const sizedTypes: readonly WidgetType[] = ["weather", "news", "climate"];

/** Suchmaschinen für die Suche in der Kopfzeile (F-SRCH-01). */
export const searchEngineIds = ["google", "duckduckgo", "startpage"] as const;
export type SearchEngine = (typeof searchEngineIds)[number];

export const searchEngines: Record<SearchEngine, { name: string; url: string }> = {
  google: { name: "Google", url: "https://www.google.com/search?q=" },
  duckduckgo: { name: "DuckDuckGo", url: "https://duckduckgo.com/?q=" },
  startpage: { name: "Startpage", url: "https://www.startpage.com/do/search?q=" },
};

export type Size = "S" | "M" | "L";

/** Themes (F-UI-01). */
export const themes = ["light", "dark", "terminal", "winter"] as const;
export type Theme = (typeof themes)[number];

/** Hintergrund (F-UI-02): eigenes Bild oder ein zufälliges Video aus der Bibliothek. */
export const backgroundModes = ["image", "video"] as const;
export type BackgroundMode = (typeof backgroundModes)[number];

/** Icon-Bibliotheken für Bookmarks (F-BM-05). */
export const iconSets = ["dashboard", "lucide"] as const;
export type IconSet = (typeof iconSets)[number];

/** icon: null = Favicon der Website, sonst "<set>:<name>", z. B. "lucide:router". */
export type Bookmark = { id: string; title: string; url: string; icon: string | null };

type WidgetBase = {
  id: string;
  title: string;
  position: number;
  size: Size | null;
  /** Hex-Farbe oder null = Farbe des Themes */
  color: string | null;
  /** Deckkraft des Hintergrunds in Prozent */
  opacity: number;
};

export type Widget = {
  [K in WidgetType]: WidgetBase & {
    type: K;
    config: WidgetConfig[K];
    bookmarks: K extends "bookmarks" ? Bookmark[] : undefined;
  };
}[WidgetType];

export type WidgetOf<K extends WidgetType> = Extract<Widget, { type: K }>;

export type WidgetPatch = Partial<Pick<WidgetBase, "title" | "size" | "color" | "opacity">> & {
  config?: unknown;
};

export type FeedItem = {
  title: string;
  link: string;
  /** ISO-Datum oder null */
  date: string | null;
  summary: string;
  image: string | null;
};

/**
 * Ein (Serien-)Termin aus einem Kalender. Zeitlich: start/end als ISO-Zeitpunkt.
 * Ganztägig: start/end als "YYYY-MM-DD", end exklusiv (wie in iCalendar).
 */
export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  url: string | null;
};

/** Eine Seite des Benutzers. slug steht in der URL: /?page=<slug>. */
export type Page = { id: string; name: string; slug: string };

/** "Mein Projekt!" → "mein-projekt" (für die URL). */
export function slugify(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug || "page";
}
