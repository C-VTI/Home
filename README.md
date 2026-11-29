# Home – persönliche Browser-Startseite

Eine selbst gebaute Startseite für den Browser, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche – frei angeordnet als Widgets, mit Login, Themes und eigenen Hintergrundbildern.

Ziel-Adresse: `home.vti.earth`

## Status

🟡 **Anforderungsphase** – noch kein Code. Anforderungen und Entscheidungen: [requirements.md](requirements.md)

## Architektur

| Teil | Technik |
|------|---------|
| Frontend | React, Vite, TypeScript, dnd-kit |
| API | Hono auf Cloudflare Pages Functions |
| Cron-Jobs | Cloudflare Worker (News-Feeds) |
| Datenbank | Cloudflare D1 mit Drizzle |
| Dateien | Cloudflare R2 |
| E-Mail | Resend |
| Wetter | Open-Meteo |
| DNS | Hosttech, CNAME `home` → `vti-home.pages.dev` |

## Nächste Schritte

1. Datenmodell entwerfen
2. Grundgerüst anlegen (React, Pages Functions, D1)
3. Erste Version: Login, Bookmarks, Notizen, Wetter, News, Suche
