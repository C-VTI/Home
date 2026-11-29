# Home – persönliche Browser-Startseite

Eine selbst gebaute Startseite für den Browser, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche – frei angeordnet als Widgets, mit Login, drei Themes (Light, Dark, Terminal) und eigenem Hintergrundbild.

Ziel-Adresse: `home.vti.earth`

## Status

🟡 **Grundgerüst** – Projekt, Datenmodell und API-Gerüst stehen, noch keine Funktionen. Anforderungen und Entscheidungen: [requirements.md](requirements.md)

## Architektur

| Teil | Technik |
|------|---------|
| Frontend | React, Vite, TypeScript, dnd-kit |
| API | Hono auf Cloudflare Pages Functions |
| Cron-Jobs | Cloudflare Worker (später, für den Website-Watcher) |
| Datenbank | Cloudflare D1 mit Drizzle |
| Dateien | Cloudflare R2 |
| E-Mail | Resend |
| Wetter | Open-Meteo |
| DNS | Hosttech, CNAME `home` → `vti-home.pages.dev` |

## Projektstruktur

```
src/                 Frontend (React)
functions/api/       Einstieg für Cloudflare Pages Functions → server/app.ts
server/app.ts        API (Hono), alle Routen unter /api
server/db/schema.ts  Datenmodell (Drizzle) – Tabellen sind dort kommentiert
shared/              Typen für Frontend und API (z. B. Widget-Einstellungen)
migrations/          SQL-Migrationen, erzeugt aus dem Schema
```

**Datenmodell:** `users` → `sessions`, `email_tokens`, `widgets` → `bookmarks`; dazu `feed_cache` und `rate_limits`. Die typabhängigen Einstellungen eines Widgets (Notiztext, Wetter-Ort, Feed-URL, Suchmaschine) stehen als JSON in `widgets.config`. Farbe und Transparenz sind eigene Spalten pro Widget; Theme und Hintergrundbild gehören zum Benutzer.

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

Lokale Secrets (z. B. `RESEND_API_KEY`) gehören in die Datei `.dev.vars` – sie wird nicht eingecheckt.

## Nächste Schritte

1. Anmeldung: Registrierung mit E-Mail-Bestätigung, Login, Passwort-Reset
2. Widgets: Bookmarks, Notizen, Suche, Wetter, News
3. Bearbeiten-Modus mit Drag & Drop
4. D1-Datenbank in Cloudflare anlegen, deployen, Domain verbinden
