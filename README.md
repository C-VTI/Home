# Home – persönliche Browser-Startseite

Eine selbst gebaute Startseite für den Browser, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben Inhalte zeigt: Bookmarks, Notizen, Wetter, News, Kalender, Geburtstage, Raumklima, die Einkaufsliste aus Zettel und eine Suche – frei angeordnet als Widgets –, dazu eine ToDo-Liste mit Tags, mit Login, vier Themes (Light, Dark, Terminal, Winter) und eigenem Hintergrundbild.

Adresse: https://home.vti.earth

## Status

🟢 **Version 1 läuft.** Anforderungen, Entscheidungen und offene Fragen: [requirements.md](requirements.md)

## Architektur

| Teil | Technik |
|------|---------|
| Frontend | React, Vite, TypeScript, dnd-kit, react-markdown, ical.js |
| API | Hono auf Cloudflare Pages Functions |
| Cron-Jobs | Cloudflare Worker (später, für den Website-Watcher) |
| Datenbank | Cloudflare D1 mit Drizzle |
| Hintergrundbild | In D1 gespeichert (im Browser verkleinert) |
| Hintergrundvideos | Bibliothek mit 450 Videos in `src/backgroundVideos.json`; der Browser lädt sie direkt von vid.usedelight.com |
| E-Mail | Resend |
| Wetter | Open-Meteo, direkt aus dem Browser abgefragt |
| News, Kalender | Von der API abgerufen und 15 Minuten in D1 zwischengespeichert; Kalender (ICS) werden im Browser ausgewertet |
| Favicons | Von der API ermittelt, im Cloudflare-Cache gespeichert |
| Raumklima | Oxocard Science+ schickt alle 5 Minuten CO₂, Temperatur und Feuchte an die API, gespeichert in D1; der Verlauf ist pro Sensor auch öffentlich lesbar (für den Familienkalender auf dem E-Ink-Display) |
| Einkaufsliste | [Zettel](https://www.zettel-app.com) über dessen MCP-Server; Anmeldung per OAuth, Tokens verschlüsselt in D1 |
| Icon-Bibliothek | Dashboard Icons (Logos) und Lucide (Symbole), über die API geladen und gecacht |
| DNS | Hosttech, CNAME `home` → `vti-home.pages.dev` |

## Projektstruktur

```
src/                 Frontend (React): App, Anmeldung, Einstellungen, Themes (styles.css)
src/page/            Seiten-Tabs, Seite, Spalten-Layout, Drag & Drop, Widget-Rahmen und -Einstellungen
src/widgets/         Die einzelnen Widget-Typen
src/todo/            ToDo-Ansicht, gemeinsamer Task-Speicher für Ansicht und Tasks-Widgets, Tag-Auswahl
public/              Favicon und App-Icons
functions/api/       Einstieg für Cloudflare Pages Functions → server/app.ts
server/app.ts        API (Hono), alle Routen unter /api
server/routes/       auth, pages, widgets, tasks, settings (Theme, Hintergrund), feed (RSS/Atom), calendar (ICS), favicon, icons, backup, sensors und climate (Raumklima), zettel (Einkaufsliste)
server/lib/          Passwort-Hashing, Sitzungen, E-Mail, Rate-Limiting, Batch-Updates, Verschlüsselung, MCP-Client, Zettel-Verbindung
server/db/schema.ts  Datenmodell (Drizzle) – Tabellen sind dort kommentiert
shared/              Typen für Frontend und API (z. B. Widget-Einstellungen, Tasks und Tag-Regeln), ICS-Auswertung und -Filter
migrations/          SQL-Migrationen, erzeugt aus dem Schema
devices/oxocard/     Programm für die Oxocard Science+ (NanoPy), sendet die Messungen
```

**Datenmodell:** `users` → `sessions`, `email_tokens`, `backgrounds`, `tasks`, `pages` → `widgets` → `bookmarks`, `sensors` → `climate_readings`, `zettel_connections`; dazu `feed_cache` (News und Kalender) und `rate_limits`. Die typabhängigen Einstellungen eines Widgets (Notiztext, Wetter-Ort, Feed-URL, Kalender-URL, Geburtstagsliste, Sensor, Einkaufsliste) stehen als JSON in `widgets.config`. Farbe und Transparenz sind eigene Spalten pro Widget; Theme und Hintergrundbild gehören zum Benutzer. Jeder Benutzer hat mindestens eine Seite; `/?page=<slug>` öffnet eine bestimmte Seite (z. B. als Startseite eines Geräts), ohne Parameter die erste.

**ToDo:** Tasks gehören dem Benutzer, nicht einer Seite; Tags und Schritte stehen als JSON am Task. Die ToDo-Ansicht (`/?view=todo`, gefiltert `&tag=Work`) und alle Tasks-Widgets teilen sich im Browser einen Speicher, der alle Tasks auf einmal lädt. Erledigte Tasks löscht die API beim Laden, sobald sie älter als 3 Tage sind (siehe E-08).

## Entwicklung

Voraussetzung: Node.js 22+

```bash
npm install
npm run db:migrate:local   # lokale Datenbank anlegen
npm run dev                # Frontend auf http://localhost:5173, API auf :8788
```

| Befehl | Zweck |
|--------|-------|
| `npm run typecheck` | TypeScript prüfen |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run db:generate` | Nach Änderungen am Schema eine neue Migration erzeugen |
| `npm run db:migrate:remote` | Neue Migrationen auf die Cloudflare-Datenbank anwenden – **vor** dem Deploy |
| `npm run deploy` | Bauen und auf Cloudflare Pages veröffentlichen |

Lokale Einstellungen gehören in die Datei `.dev.vars` (wird nicht eingecheckt):

```
APP_URL=http://localhost:5173
# RESEND_API_KEY=re_...   ohne Key werden E-Mails nur in die Konsole geschrieben
# TOKEN_KEY=...           nur für Zettel: Schlüssel für die gespeicherten Tokens, erzeugen mit: openssl rand -base64 32
```

In Produktion ist `TOKEN_KEY` ein Pages-Secret (`npx wrangler pages secret put TOKEN_KEY`), mit einem anderen Wert als lokal. Wird er geändert, muss man Zettel neu verbinden.

## Nächste Schritte

1. Rückmeldungen aus dem Alltag einarbeiten

## Credits

- Logos: [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) – Apache-2.0
- Symbole: [Lucide](https://lucide.dev) – ISC
