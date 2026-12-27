/**
 * Backup eines Benutzers als JSON-Datei (F-BAK). Ohne IDs: Beim Import werden neue vergeben,
 * die Reihenfolge ergibt sich aus der Reihenfolge in den Listen.
 */
import type { BackgroundMode, SearchEngine, Size, Theme, WidgetConfig, WidgetType } from "./widgets";

export const BACKUP_APP = "vti-home";
export const BACKUP_VERSION = 1;

export type BackupWidget = {
  [K in WidgetType]: {
    type: K;
    title: string;
    size: Size | null;
    color: string | null;
    opacity: number;
    config: WidgetConfig[K];
    /** Nur bei Bookmark-Widgets */
    bookmarks?: { title: string; url: string; icon: string | null }[];
  };
}[WidgetType];

export type Backup = {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  settings: { theme: Theme; searchEngine: SearchEngine | null; backgroundMode: BackgroundMode };
  /** Hintergrundbild als Base64, null = keins */
  background: { contentType: string; data: string } | null;
  pages: { name: string; widgets: BackupWidget[] }[];
  tasks: {
    title: string;
    notes: string;
    url: string | null;
    tags: string[];
    steps: { id: string; title: string; done: boolean }[];
    dueDate: string | null;
    /** ISO-Zeitpunkt des Abhakens, null = offen */
    doneAt: string | null;
  }[];
};
