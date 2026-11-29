# Home – persönliche Browser-Startseite

Eine selbst gebaute Startseite für den Browser, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche – frei angeordnet als Widgets, mit Login, drei Themes (Light, Dark, Terminal) und eigenem Hintergrundbild.

Adresse: https://home.vti.earth

## Status

🟡 **In Arbeit** – Anmeldung, alle Widgets (Bookmarks, Notizen, Suche, Wetter, News) und Drag & Drop funktionieren. Themes (Light, Dark, Terminal) und Hintergrundbild sind eingebaut. Anforderungen und Entscheidungen: [requirements.md](requirements.md)

## Architektur

| Teil | Technik |
|------|---------|
| Frontend | React, Vite, TypeScript, dnd-kit |
| API | Hono auf Cloudflare Pages Functions |
| Cron-Jobs | Cloudflare Worker (später, für den Website-Watcher) |
| Datenbank | Cloudflare D1 mit Drizzle |
| Hintergrundbild | In D1 gespeichert (im Browser verkleinert) |
| E-Mail | Resend |
| Wetter | Open-Meteo, direkt aus dem Browser abgefragt |
| Favicons | Von der API ermittelt, im Cloudflare-Cache gespeichert |
| DNS | Hosttech, CNAME `home` → `vti-home.pages.dev` |

## Projektstruktur

```
src/                 Frontend (React)
functions/api/       Einstieg für Cloudflare Pages Functions → server/app.ts
server/app.ts        API (Hono), alle Routen unter /api
server/routes/       auth, widgets, settings (Theme, Hintergrund), feed (RSS/Atom), favicon
src/page/            Seite, Spalten-Layout, Widget-Rahmen und -Einstellungen
src/widgets/         Die einzelnen Widget-Typen
server/db/schema.ts  Datenmodell (Drizzle) – Tabellen sind dort kommentiert
shared/              Typen für Frontend und API (z. B. Widget-Einstellungen)
migrations/          SQL-Migrationen, erzeugt aus dem Schema
```

**Datenmodell:** `users` → `sessions`, `email_tokens`, `backgrounds`, `widgets` → `bookmarks`; dazu `feed_cache` und `rate_limits`. Die typabhängigen Einstellungen eines Widgets (Notiztext, Wetter-Ort, Feed-URL, Suchmaschine) stehen als JSON in `widgets.config`. Farbe und Transparenz sind eigene Spalten pro Widget; Theme und Hintergrundbild gehören zum Benutzer.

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
| `npm run deploy` | Bauen und auf Cloudflare Pages veröffentlichen |
| `npm run db:migrate:remote` | Neue Migrationen auf die Cloudflare-Datenbank anwenden (vor dem Deploy) |

Lokale Einstellungen gehören in die Datei `.dev.vars` (wird nicht eingecheckt):

```
APP_URL=http://localhost:5173
# RESEND_API_KEY=re_...   ohne Key werden E-Mails nur in die Konsole geschrieben
```

## Nächste Schritte

1. Rückmeldungen aus dem Alltag einarbeiten
