# Anforderungen – Browser-Startseite „Home"

Status: **Entwurf** · Stand: 29.11.2026

Dieses Dokument sammelt die Anforderungen an eine persönliche Browser-Startseite. Abschnitt 2–4 enthält die festgelegten Anforderungen, Abschnitt 5 die getroffenen Entscheidungen und Abschnitt 6 die noch offenen Fragen.

Priorität: **M** = Muss · **S** = Soll · **K** = Kann (nice to have) · **Später** = bewusst nicht in der ersten Version

---

## 1. Ziel

Eine selbst gebaute Startseite in der Cloud, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben persönlichen Inhalte zeigt: Bookmarks, Notizen, Wetter, News und eine Suche. Inhalte werden als Widgets frei auf der Seite angeordnet. Mehrere Benutzer können sich selbst registrieren und verwalten. Vorbild ist die bestehende Startseite (Screenshots im Anhang der ersten Besprechung).

## 2. Funktionale Anforderungen

### 2.1 Benutzer & Anmeldung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-AUTH-01 | Anmeldung mit Benutzername (E-Mail) und Passwort. | M |
| F-AUTH-02 | Jeder Benutzer sieht und bearbeitet nur seine eigenen Inhalte. | M |
| F-AUTH-03 | Die Inhalte werden serverseitig gespeichert, damit sie auf allen Geräten gleich sind. | M |
| F-AUTH-04 | Mehrere Benutzer. Jeder kann sich selbst registrieren. | M |
| F-AUTH-05 | Passwort vergessen: Reset per E-Mail-Link. | M |
| F-AUTH-06 | Benutzer können ihr Passwort ändern und ihr Konto selbst löschen. | S |
| F-AUTH-07 | Man bleibt so lange wie möglich angemeldet (langlebige Sitzung, die bei Nutzung verlängert wird). | M |
| F-AUTH-08 | Abmelden ist möglich (auf diesem Gerät). | M |
| F-AUTH-09 | Keine Admin-Rolle, keine 2FA, keine Passkeys. | – |

### 2.2 Seite, Widgets & Layout

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WID-01 | Pro Benutzer genau eine Seite. | M |
| F-WID-02 | Alle Inhalte (Bookmarks, Notizen, Wetter, News, Suche) sind Widgets. | M |
| F-WID-03 | Widgets können hinzugefügt, entfernt und per Drag & Drop verschoben werden. | M |
| F-WID-04 | Widgets haben einen Titel (z. B. „News", „Home", „Tech"). | M |
| F-WID-05 | Bookmark- und Notiz-Widgets passen ihre Höhe automatisch dem Inhalt an (Anzahl Bookmarks, Textlänge). | M |
| F-WID-06 | Wetter- und News-Widgets haben eine wählbare Grösse S / M / L. | S |
| F-WID-07 | Das Layout ist responsive: die Anzahl Spalten richtet sich nach der Bildschirmbreite (iPhone: 1 Spalte, grosser Bildschirm: 4+ Spalten). Die Reihenfolge der Widgets bleibt erhalten. | M |
| F-WID-08 | Mehrere Seiten pro Benutzer. | Später |

### 2.3 Bookmarks

| ID | Anforderung | Prio |
|----|-------------|------|
| F-BM-01 | Ein Bookmark besteht aus URL, Titel und Icon. | M |
| F-BM-02 | Standard-Icon ist das Favicon der Website; es wird automatisch ermittelt und serverseitig zwischengespeichert. | M |
| F-BM-03 | Alternativ kann ein Icon aus einer freien Icon-Bibliothek ausgewählt werden (z. B. für Router, NAS). | S |
| F-BM-04 | Wird kein Favicon gefunden, wird ein Ersatz-Icon angezeigt (z. B. Anfangsbuchstabe). | M |
| F-BM-05 | Bookmarks werden in Bookmark-Widgets gruppiert (ein Widget = eine Gruppe). | M |
| F-BM-06 | Bookmarks können angelegt, bearbeitet, gelöscht und sortiert werden. | M |

### 2.4 Notizen

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NOTE-01 | Notiz-Widget mit Plaintext. URLs im Text werden klickbar dargestellt. | M |
| F-NOTE-02 | Markdown-Unterstützung (Listen, Links, Überschriften). | Später |

### 2.5 Wetter

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WX-01 | Wetter-Widget für einen konfigurierbaren Standort (Suche nach Ortsname). | M |
| F-WX-02 | Anzeige aktuelles Wetter (Temperatur, Zustand, gefühlte Temperatur, Hoch/Tief). | M |
| F-WX-03 | Mehrtägige Vorhersage (Tag, Symbol, Regenwahrscheinlichkeit, Max/Min); Umfang abhängig von der Grösse S/M/L. | S |
| F-WX-04 | Datenquelle: Open-Meteo (siehe Entscheidungen). | M |

### 2.6 News

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NEWS-01 | News-Widget, das einen RSS/Atom-Feed anzeigt. Die Feed-URL ist konfigurierbar. | M |
| F-NEWS-02 | Startfeed: SRF News – `https://www.srf.ch/news/bnf/rss/1646` | M |
| F-NEWS-03 | Liste mit Titel und Zeit; neuester Artikel hervorgehoben mit Bild und Anriss (abhängig von der Grösse S/M/L). | S |
| F-NEWS-04 | Blättern durch ältere Einträge (Seiten). | S |
| F-NEWS-05 | Feeds werden serverseitig abgerufen und zwischengespeichert. | M |

### 2.7 Suche

| ID | Anforderung | Prio |
|----|-------------|------|
| F-SRCH-01 | Suchfeld auf der Startseite. | M |
| F-SRCH-02 | Die Suchmaschine ist konfigurierbar (z. B. Google, DuckDuckGo, Startpage). | M |

### 2.8 Darstellung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-UI-01 | Themes, z. B. „Terminal" (grüne Schrift auf schwarzem Hintergrund). | K |
| F-UI-02 | Eigene Hintergrundbilder hochladen. | K |

### 2.9 Website-Watcher (Zukunft, noch nicht spezifiziert)

Ein Widget, das Webseiten regelmässig prüft und Änderungen meldet, z. B. neue Events bei einem Anbieter, ob ein Produkt an Lager ist, ob freie Wohnungen ausgeschrieben sind. Die Details werden später spezifiziert. Für Architektur und Hosting gilt aber schon jetzt:

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WATCH-01 | Website-Watcher als Widget. | Später |
| F-WATCH-02 | Architektur und Hosting müssen zeitgesteuerte Hintergrund-Jobs ermöglichen, unabhängig davon, ob ein Benutzer die Seite offen hat. | M |
| F-WATCH-03 | Architektur und Hosting dürfen das spätere Abrufen von Seiten, die JavaScript benötigen, nicht ausschliessen (Headless-Browser). | S |

## 3. Nicht-funktionale Anforderungen

| ID | Anforderung | Prio |
|----|-------------|------|
| NF-01 | Läuft in aktuellen Browsern auf macOS, Windows und iOS (Safari, Chrome, Firefox, Edge). | M |
| NF-02 | Responsive Darstellung von Smartphone bis Desktop. | M |
| NF-03 | Öffentlich im Internet erreichbar unter einer eigenen Subdomain, nur über HTTPS. | M |
| NF-04 | Passwörter werden nur als sicherer Hash gespeichert (z. B. Argon2/bcrypt). | M |
| NF-05 | Schutz gegen Passwort-Raten (Rate-Limiting bei Login, Registrierung und Passwort-Reset). | M |
| NF-06 | Betrieb in der Cloud; Kosten möglichst im Gratis-Bereich von Cloudflare (Workers-Paid-Plan für 5 $/Monat ist akzeptabel, falls nötig – noch zu bestätigen). | S |
| NF-07 | Die Seite ist als Homepage im Browser verwendbar und lädt schnell. | M |

## 4. Abgrenzung (nicht im Umfang)

- Keine Browser-Erweiterung (auch nicht für die „Neuer Tab"-Seite)
- Keine Admin-Rolle bzw. Benutzerverwaltung durch Dritte
- Keine 2FA / Passkeys
- Keine fertige Open-Source-Startseite – es wird selbst gebaut

---

## 5. Entscheidungen

| # | Thema | Entscheidung | Begründung |
|---|-------|--------------|------------|
| E-01 | Hosting | Cloud, öffentlich, geschützt mit Login. Anbieter siehe offene Frage O-01. | Zugriff von überall, auch vom iPhone unterwegs. |
| E-02 | Benutzer | Mehrere Benutzer mit Selbstregistrierung, kein Admin. | |
| E-03 | Sitzung | So lange wie möglich angemeldet bleiben, keine 2FA/Passkeys. | Bequemlichkeit für eine Startseite. |
| E-04 | Browser-Integration | Keine Erweiterung. | |
| E-05 | Layout | Drag & Drop; Höhe automatisch nach Inhalt; Wetter/News in S/M/L; responsive Spalten. | Funktioniert auf iPhone und grossem Bildschirm. |
| E-06 | Seiten | Eine Seite pro Benutzer, mehrere später. | |
| E-07 | Eigenbau | Selbst bauen statt Homarr/Dashy/Homepage anpassen. | |
| E-08 | Notizen | Start mit Plaintext, Markdown später. | |
| E-09 | Wetter | [Open-Meteo](https://open-meteo.com): kostenlos für nicht-kommerzielle Nutzung, kein API-Key, nutzt u. a. das MeteoSchweiz-Modell, inkl. Orts-Suche (Geocoding). | Einfach, ohne Registrierung, gute Daten für die Schweiz. |
| E-10 | News | Start mit dem RSS-Feed von SRF News. | |
| E-11 | Icon-Bibliotheken | Kandidaten: [Lucide](https://lucide.dev) / [Tabler Icons](https://tabler.io/icons) (allgemeine Symbole), [Simple Icons](https://simpleicons.org) (Marken-Logos), [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Self-Hosting-Apps wie Plex, Synology, Home Assistant). Lizenzen vor Verwendung prüfen. | Frei nutzbar, decken Heimnetz-Geräte und Apps ab. |
| E-12 | Registrierung | Offen für alle, vorerst keine Einschränkung (kein Einladungscode, kein Captcha). | Bei Missbrauch später nachrüsten. |
| E-13 | Cloud-Anbieter | **Cloudflare**: Workers (Backend/API, Cron-Jobs), D1 (Datenbank), R2 (Hintergrundbilder, Icons), eigene Subdomain. Der Website-Watcher wird als eigene Komponente gebaut, damit er bei Bedarf (Headless-Browser, IP-Blockierungen) z. B. als Docker-Container auf das NAS zu Hause umziehen kann. | Grosszügiger Gratis-Bereich, kaum Wartung, Cron-Jobs integriert; nicht vom Visual-Studio-Guthaben abhängig. |
| E-14 | Bearbeitungsmodus | Layout (Drag & Drop, Widgets hinzufügen/entfernen) nur in einem expliziten Bearbeiten-Modus. | Kein versehentliches Verschieben. |
| E-15 | Bearbeiten auf dem iPhone | Das Layout muss auf dem iPhone nicht bearbeitbar sein. Inhalte von Widgets (Bookmarks, Notizen, Einstellungen) müssen auf dem iPhone bearbeitet werden können. | Layout wird am grossen Bildschirm gemacht, Inhalte auch unterwegs. |
| E-16 | Domain | `home.vti.earth`. Die Domain `vti.earth` liegt bei Hosttech; der Eintrag wird dort als CNAME (oder A-Record) erstellt. Umsetzung siehe O-27. | |
| E-17 | Tech-Stack | TypeScript durchgehend, Frontend mit React. | |
| E-18 | DNS-Anbindung | DNS bleibt bei Hosttech. CNAME `home.vti.earth` → `<projekt>.pages.dev`. Frontend und API laufen auf **Cloudflare Pages** (API als Pages Functions); Cron-Jobs (News, Watcher) laufen in einem separaten Worker ohne eigene Domain. Beide nutzen dieselbe D1-Datenbank und denselben R2-Speicher. | Kein DNS-Umzug parallel zur Mail-Migration zu Proton; späterer Umzug zu Cloudflare-DNS bleibt möglich. |
| E-19 | E-Mail-Versand | [Resend](https://resend.com), Absender-Domain `vti.earth` (z. B. `noreply@vti.earth`). DNS-Einträge (SPF/DKIM) bei Hosttech; Resend nutzt dafür eigene Einträge (Subdomain `send` und `resend._domainkey`), die die Mail-Einträge der Hauptdomain (Proton) nicht berühren. | Gratis-Bereich reicht, einfache Integration in Workers. |
| E-20 | Neue Benutzer | Nach der Registrierung erscheint eine leere Seite. | Vorlage mit Beispiel-Widgets eventuell später. |

---

## 6. Offene Fragen (zu besprechen)

### 6.1 Betrieb & Hosting
- ~~**O-01 Cloud-Anbieter**~~ → entschieden: Cloudflare, siehe E-13.
- ~~**O-02 E-Mail-Versand**~~ → entschieden, siehe E-19.
- ~~**O-27 DNS-Anbindung an Cloudflare**~~ → entschieden, siehe E-18.
- **O-03 Backup:** Wie werden Daten und hochgeladene Bilder gesichert? Export/Import als JSON für Benutzer?

### 6.2 Benutzer & Sicherheit
- ~~**O-04 Offene Registrierung**~~ → entschieden, siehe E-12.
- **O-05 Benutzername:** Ist die E-Mail-Adresse der Benutzername, oder gibt es einen separaten Namen?
- ~~**O-06 Leere Seite**~~ → entschieden, siehe E-20.

### 6.3 Layout
- ~~**O-07 Bearbeitungsmodus**~~ → entschieden, siehe E-14.
- ~~**O-08 Bearbeiten auf dem iPhone**~~ → entschieden, siehe E-15.

### 6.4 Bookmarks
- **O-09 Tooltip/Beschreibung:** Soll beim Hovern eine Beschreibung erscheinen (wie im Beispiel bei SBB)?
- **O-10 Öffnen:** Gleicher Tab oder neuer Tab – global oder pro Bookmark einstellbar?
- **O-11 Import:** Bestehende Bookmarks aus dem Browser (HTML-Export) oder der aktuellen Startseite übernehmen?
- **O-12 Verschieben** von Bookmarks zwischen Widgets per Drag & Drop?

### 6.5 Notizen
- **O-13 Farbe** pro Notiz-Widget (im Beispiel gelb und hell)?

### 6.6 Wetter
- **O-14 Mehrere Standorte** in einem Widget (umschaltbar) oder ein Widget pro Standort?

### 6.7 News
- **O-15 Mehrere Feeds** in einem Widget zusammenführen oder ein Widget pro Feed?
- **O-16 Aktualisierung:** Wie oft werden Feeds neu geladen (Vorschlag: alle 15 Minuten)?

### 6.8 Suche
- **O-17 Mehrere Suchmaschinen** zur Auswahl direkt am Suchfeld (wie das Globus-Menü im Beispiel) oder nur eine Standard-Suchmaschine?
- **O-18 Suchvorschläge** während der Eingabe? **Tastaturkürzel** (z. B. `/` fokussiert das Suchfeld)?
- **O-19 Bookmarks durchsuchen:** Soll das Suchfeld auch eigene Bookmarks finden?

### 6.9 Geräte
- **O-20 iPhone:** Als Web-App auf dem Home-Bildschirm installierbar (PWA)?
- **O-21 Offline:** Soll die zuletzt geladene Seite auch ohne Verbindung angezeigt werden?

### 6.10 Darstellung
- **O-22 Welche Themes** konkret (Hell, Dunkel, Terminal, …)? Automatisch hell/dunkel nach System-Einstellung?
- **O-23 Hintergrund:** Ein Bild oder Rotation mehrerer Bilder? Transparenz/Unschärfe der Widgets einstellbar?
- **O-24 Sprache** der Oberfläche: Deutsch, Englisch, beides?

### 6.11 Weitere Widgets (Ideen)
- **O-25** Uhr/Datum, Kalender (Google/iCloud), To-do-Liste, Aktien/Währungen. Welche davon sind interessant – jetzt oder später?

### 6.12 Technik
- **O-26 Technologie-Stack:** TypeScript und React sind entschieden (E-17). Offen: Backend-Framework für Workers (Vorschlag: Hono), Drag-&-Drop-Bibliothek (z. B. dnd-kit), Datenbankzugriff (z. B. Drizzle ORM für D1).
