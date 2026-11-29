# Home – persönliche Browser-Startseite

Eine selbst betriebene Startseite für den Browser, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche – frei angeordnet als Widgets, mit Login, Themes und eigenen Hintergrundbildern.

## Status

🟡 **Anforderungsphase** – es gibt noch keinen Code. Aktuell werden die Anforderungen gesammelt und offene Fragen geklärt.

## Dokumente

| Datei | Inhalt |
|-------|--------|
| [requirements.md](requirements.md) | Anforderungen und offene Fragen |

## Funktionsumfang (geplant)

- **Bookmarks** mit Favicon und Titel, gruppiert in Widgets
- **Notizen** mit Listen und Links
- **Wetter** für einen konfigurierbaren Standort inkl. Vorhersage
- **News** aus RSS/Atom-Feeds
- **Suchfeld** mit wählbarer Suchmaschine
- **Widgets** frei platzierbar, Layout passt sich der Bildschirmbreite an
- **Login** mit Benutzername/Passwort, Inhalte pro Benutzer, synchron auf allen Geräten
- **Themes** (z. B. „Terminal": grün auf schwarz) und hochladbare Hintergründe

## Hosting

Cloudflare, erreichbar unter `home.vti.earth` (CNAME bei Hosttech → Cloudflare Pages):

- **Pages:** Frontend und API (Pages Functions)
- **Worker:** Cron-Jobs (News-Feeds, später Website-Watcher)
- **D1:** Datenbank
- **R2:** Dateien (Hintergrundbilder, Icons)

## Technologie

TypeScript, React (Frontend), Cloudflare Pages Functions und Workers (Backend).

## Nächste Schritte

1. Offene Fragen in [requirements.md](requirements.md#6-offene-fragen-zu-besprechen) klären
2. Grobes Design / Datenmodell entwerfen
3. Erste Version (MVP) umsetzen

## Repository

GitHub: <https://github.com/C-VTI/Home>
