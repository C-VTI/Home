/** Einstellungen pro Widget-Typ (Spalte widgets.config). Wird von Frontend und API verwendet. */
export type WidgetConfig = {
  bookmarks: Record<string, never>;
  notes: { text: string };
  weather: { place: string; latitude: number; longitude: number };
  news: { feedUrl: string };
  search: { engine: SearchEngine };
};

export type SearchEngine = "google" | "duckduckgo" | "startpage";

export const searchEngines: Record<SearchEngine, { name: string; url: string }> = {
  google: { name: "Google", url: "https://www.google.com/search?q=" },
  duckduckgo: { name: "DuckDuckGo", url: "https://duckduckgo.com/?q=" },
  startpage: { name: "Startpage", url: "https://www.startpage.com/do/search?q=" },
};
