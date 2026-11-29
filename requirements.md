# Anforderungen – Browser-Startseite „Home"

Status: **Entwurf** · Stand: 29.11.2026

Priorität: **M** = Muss · **S** = Soll · **K** = Kann · **Später** = nicht in der ersten Version

## 1. Ziel

Eine selbst gebaute Startseite unter `home.vti.earth`, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben persönlichen Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche – frei angeordnet als Widgets. Mehrere Benutzer registrieren und verwalten sich selbst.

## 2. Funktionale Anforderungen

### 2.1 Benutzer & Anmeldung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-AUTH-01 | Anmeldung mit E-Mail-Adresse und Passwort. | M |
| F-AUTH-02 | Selbstregistrierung, offen für alle (kein Einladungscode, kein Captcha). Nach der Registrierung erscheint eine leere Seite. | M |
| F-AUTH-03 | Jeder Benutzer sieht und bearbeitet nur seine eigenen Inhalte; gespeichert wird serverseitig, damit alle Geräte dasselbe zeigen. | M |
| F-AUTH-04 | Passwort vergessen: Reset per E-Mail-Link. | M |
| F-AUTH-05 | So lange wie möglich angemeldet bleiben (Sitzung verlängert sich bei Nutzung). Abmelden ist möglich. | M |
| F-AUTH-06 | Passwort ändern und Konto selbst löschen. | S |

### 2.2 Seite, Widgets & Layout

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WID-01 | Eine Seite pro Benutzer. Alle Inhalte sind Widgets mit Titel. | M |
| F-WID-02 | In einem **Bearbeiten-Modus** können Widgets hinzugefügt, entfernt und per Drag & Drop verschoben werden. | M |
| F-WID-03 | Inhalte von Widgets (Bookmarks, Notizen, Einstellungen) sind auf allen Geräten bearbeitbar; das Layout nur auf grossen Bildschirmen (nicht auf dem iPhone). | M |
| F-WID-04 | Bookmark- und Notiz-Widgets passen ihre Höhe dem Inhalt an; Wetter und News haben die Grösse S / M / L. | M |
| F-WID-05 | Responsive: Spaltenzahl nach Bildschirmbreite (iPhone 1 Spalte, grosser Bildschirm 4+), Reihenfolge bleibt erhalten. | M |
| F-WID-06 | Mehrere Seiten pro Benutzer. | Später |

### 2.3 Bookmarks

| ID | Anforderung | Prio |
|----|-------------|------|
| F-BM-01 | Ein Bookmark hat URL, Titel und Icon. Ein Bookmark-Widget ist eine Gruppe von Bookmarks. | M |
| F-BM-02 | Bookmarks anlegen, bearbeiten, löschen, sortieren. | M |
| F-BM-03 | Icon = Favicon der Website, automatisch ermittelt und zwischengespeichert. Fallback: Anfangsbuchstabe. | M |
| F-BM-04 | Alternativ ein Icon aus einer freien Icon-Bibliothek wählen (z. B. für Router, NAS). | S |

### 2.4 Notizen

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NOTE-01 | Plaintext; URLs werden klickbar dargestellt. | M |
| F-NOTE-02 | Markdown. | Später |

### 2.5 Wetter

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WX-01 | Konfigurierbarer Standort (Suche nach Ortsname). | M |
| F-WX-02 | Aktuell: Temperatur, Zustand, gefühlt, Hoch/Tief. | M |
| F-WX-03 | Vorhersage mehrerer Tage (Symbol, Regenwahrscheinlichkeit, Max/Min), Umfang je nach Grösse. | S |

### 2.6 News

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NEWS-01 | RSS/Atom-Feed mit konfigurierbarer URL, serverseitig abgerufen und zwischengespeichert. Erster Feed: SRF News `https://www.srf.ch/news/bnf/rss/1646`. | M |
| F-NEWS-02 | Liste mit Titel und Zeit; neuester Artikel mit Bild und Anriss (je nach Grösse); Blättern. | S |

### 2.7 Suche

| ID | Anforderung | Prio |
|----|-------------|------|
| F-SRCH-01 | Suchfeld mit konfigurierbarer Suchmaschine (z. B. Google, DuckDuckGo, Startpage). | M |

### 2.8 Darstellung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-UI-01 | Themes, z. B. „Terminal" (grün auf schwarz). | K |
| F-UI-02 | Eigene Hintergrundbilder hochladen. | K |

### 2.9 Website-Watcher

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WATCH-01 | Widget, das Webseiten regelmässig prüft und Änderungen meldet (neue Events, Produkt an Lager, freie Wohnungen). Noch nicht spezifiziert. | Später |

Die Architektur muss das später ermöglichen: zeitgesteuerte Jobs (Cron-Worker) und optional ein Headless-Browser (Cloudflare Browser Run oder ein ausgelagerter Container, z. B. Azure Container Apps oder NAS).

## 3. Nicht-funktionale Anforderungen

| ID | Anforderung | Prio |
|----|-------------|------|
| NF-01 | Aktuelle Browser auf macOS, Windows und iOS (Safari, Chrome, Firefox, Edge). | M |
| NF-02 | Öffentlich erreichbar unter `home.vti.earth`, nur HTTPS. | M |
| NF-03 | Passwörter nur als sicherer Hash (PBKDF2 über die Web-Crypto-API, die Cloudflare nativ bietet). | M |
| NF-04 | Rate-Limiting bei Login, Registrierung und Passwort-Reset. | M |
| NF-05 | Lädt schnell; als Browser-Homepage verwendbar. | M |
| NF-06 | Kosten möglichst im Gratis-Bereich von Cloudflare. | S |

## 4. Nicht im Umfang

- Browser-Erweiterung (auch nicht für „Neuer Tab")
- Admin-Rolle, 2FA, Passkeys
- Anpassen einer fertigen Open-Source-Startseite (Homarr, Dashy, …) – es wird selbst gebaut

## 5. Technische Entscheidungen

| # | Thema | Entscheidung | Begründung |
|---|-------|--------------|------------|
| E-01 | Hosting | **Cloudflare Pages (klassisch)**, Projekt `vti-home`: Frontend und API (Pages Functions). Ein separater **Worker** für Cron-Jobs (News-Feeds, später Watcher). **D1** als Datenbank, **R2** für Dateien (Hintergründe, Icons). | Gratis, schnell, kaum Wartung. Verglichen mit Cloudflare Workers, Azure Static Web Apps und Azure Container Apps. |
| E-02 | Domain & DNS | DNS bleibt bei Hosttech. CNAME `home.vti.earth` → `vti-home.pages.dev` (erst anlegen, nachdem die Domain im Pages-Dashboard eingetragen ist). | Workers-Domains bräuchten Cloudflare-DNS. Pages wird nicht abgeschaltet, bekommt aber keine neuen Funktionen; der Code bleibt auf Workers übertragbar. |
| E-03 | Tech-Stack | TypeScript, React + Vite (Frontend), [Hono](https://hono.dev) (API), [dnd-kit](https://dndkit.com) (Drag & Drop), [Drizzle](https://orm.drizzle.team) (Datenbankzugriff und Migrationen für D1). | Verbreitet, leichtgewichtig, laufen auf Cloudflare; Hono läuft auf Pages und Workers gleich. |
| E-04 | Wetter | [Open-Meteo](https://open-meteo.com) inkl. Orts-Suche. | Kostenlos, kein API-Key, nutzt u. a. das MeteoSchweiz-Modell. |
| E-05 | E-Mail-Versand | [Resend](https://resend.com), Absender `noreply@vti.earth`. DNS-Einträge bei Hosttech (Subdomain `send`, `resend._domainkey`) – berühren die Office-365-Einträge nicht. API-Key als Pages-Secret. | Gratis-Bereich reicht, einfache Integration. |
| E-06 | Icons | Kandidaten: [Lucide](https://lucide.dev), [Tabler Icons](https://tabler.io/icons), [Simple Icons](https://simpleicons.org), [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons). Lizenzen vor Verwendung prüfen. | Frei, decken Geräte, Marken und Self-Hosting-Apps ab. |

## 6. Offene Fragen

Können während der Umsetzung geklärt werden.

**Betrieb**
- O-01 Backup der Daten und Bilder? Export/Import als JSON für Benutzer?
- O-02 Muss die E-Mail-Adresse bei der Registrierung bestätigt werden (sonst kann jemand fremde Adressen registrieren)?
- O-03 Reicht das CPU-Limit des Gratis-Plans (10 ms pro Anfrage) für das Passwort-Hashing? Sonst Workers Paid (5 $/Monat).

**Bookmarks**
- O-04 Beschreibung als Tooltip beim Hovern?
- O-05 Öffnen im gleichen oder neuen Tab – global oder pro Bookmark?
- O-06 Import aus dem Browser (HTML-Export) oder der aktuellen Startseite?
- O-07 Bookmarks zwischen Widgets verschieben?

**Widgets**
- O-08 Farbe pro Notiz-Widget?
- O-09 Wetter: mehrere Standorte in einem Widget oder ein Widget pro Standort?
- O-10 News: mehrere Feeds in einem Widget? Aktualisierung (Vorschlag: alle 15 Minuten)?
- O-11 Suche: Auswahl mehrerer Suchmaschinen am Suchfeld? Vorschläge? Tastaturkürzel `/`? Bookmarks mit durchsuchen?
- O-12 Weitere Widgets: Uhr/Datum, Kalender, To-do, Aktien/Währungen?

**Geräte & Darstellung**
- O-13 Auf dem iPhone als Web-App installierbar (PWA)? Offline die zuletzt geladene Seite zeigen?
- O-14 Welche Themes (Hell, Dunkel, Terminal)? Automatisch nach System-Einstellung?
- O-15 Hintergrund: ein Bild oder Rotation? Transparenz der Widgets einstellbar?
- O-16 Sprache der Oberfläche: Deutsch, Englisch oder beides?
