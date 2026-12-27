# Anforderungen – Browser-Startseite „Home"

Status: **Version 1 umgesetzt, ToDo und Raumklima ergänzt** · Stand: 18.12.2026

Priorität: **M** = Muss · **S** = Soll · **Später** = nicht in der ersten Version

## 1. Ziel

Eine selbst gebaute Startseite unter `home.vti.earth`, die auf allen Geräten (MacBook, PC, iPhone, …) dieselben persönlichen Inhalte zeigt: Bookmarks, Notizen, Wetter, News, Kalender, eine Suche und Aufgaben (ToDo) – frei angeordnet als Widgets. Mehrere Benutzer registrieren und verwalten sich selbst.

## 2. Funktionale Anforderungen

### 2.1 Benutzer & Anmeldung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-AUTH-01 | Anmeldung mit E-Mail-Adresse und Passwort. | M |
| F-AUTH-02 | Selbstregistrierung, offen für alle (kein Einladungscode, kein Captcha): Man gibt nur die E-Mail-Adresse ein und setzt das Passwort über den Bestätigungslink. Danach erscheint eine leere Seite. | M |
| F-AUTH-03 | Jeder Benutzer sieht und bearbeitet nur seine eigenen Inhalte; gespeichert wird serverseitig, damit alle Geräte dasselbe zeigen. | M |
| F-AUTH-04 | Passwort vergessen: Reset per E-Mail-Link. | M |
| F-AUTH-05 | So lange wie möglich angemeldet bleiben (Sitzung 1 Jahr, verlängert sich bei Nutzung). Abmelden ist möglich. | M |
| F-AUTH-06 | Passwort ändern und Konto selbst löschen. | S |

### 2.2 Seite, Widgets & Layout

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WID-01 | Alle Inhalte sind Widgets mit Titel auf einer Seite des Benutzers. | M |
| F-WID-02 | In einem **Bearbeiten-Modus** können Widgets hinzugefügt, entfernt und per Drag & Drop verschoben werden. | M |
| F-WID-03 | Inhalte von Widgets (Bookmarks, Notizen, Einstellungen) sind auf allen Geräten bearbeitbar; das Layout nur auf grossen Bildschirmen (nicht auf dem iPhone). | M |
| F-WID-04 | Bookmark-, Notiz-, Kalender- und Birthdays-Widgets passen ihre Höhe dem Inhalt an; Wetter und News haben die Grösse S / M / L. | M |
| F-WID-05 | Responsive: Spaltenzahl nach Bildschirmbreite (iPhone 1 Spalte, grosser Bildschirm 4+), Reihenfolge bleibt erhalten. | M |
| F-WID-06 | Jedes Widget hat eine konfigurierbare Farbe und Transparenz. | S |
| F-WID-07 | Mehrere Seiten pro Benutzer (z. B. Work, Private, ein Projekt), als Tabs oben links umschaltbar. Im Bearbeiten-Modus anlegen, umbenennen, sortieren, löschen (mindestens eine bleibt). Im Bearbeiten-Modus lässt sich ein Widget auf den Tab einer anderen Seite ziehen; es landet dort an letzter Stelle. | S |
| F-WID-08 | Jede Seite hat eine eigene URL (`/?page=work`), damit ein Gerät sie als Lesezeichen oder Startseite öffnen kann. Ohne Parameter erscheint die erste Seite. Umbenennen ändert die URL. | S |

### 2.3 Bookmarks

| ID | Anforderung | Prio |
|----|-------------|------|
| F-BM-01 | Ein Bookmark hat URL, Titel und Icon. Ein Bookmark-Widget ist eine Gruppe von Bookmarks. | M |
| F-BM-02 | Bookmarks anlegen, bearbeiten, löschen, sortieren. | M |
| F-BM-03 | Bookmarks öffnen immer in einem neuen Tab. | M |
| F-BM-04 | Icon = Favicon der Website, automatisch ermittelt und zwischengespeichert. Fallback: Anfangsbuchstabe. | M |
| F-BM-05 | Alternativ ein Icon aus einer freien Icon-Bibliothek wählen (z. B. für Router, NAS). Standard bleibt das Favicon; die Bibliothek ist eine Option im Bookmark-Formular mit manueller Suche. | S |

### 2.4 Notizen

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NOTE-01 | Plaintext; URLs werden klickbar dargestellt. | M |
| F-NOTE-02 | Markdown (GitHub-Variante: Überschriften, Listen, Checklisten, Links, Code, Tabellen). Einzelne Zeilenumbrüche bleiben erhalten, damit reiner Text wie bisher aussieht. | S |

### 2.5 Wetter

| ID | Anforderung | Prio |
|----|-------------|------|
| F-WX-01 | Ein Standort pro Wetter-Widget, konfigurierbar über die Suche nach Ortsname. | M |
| F-WX-02 | Aktuell: Temperatur, Zustand, gefühlt, Hoch/Tief. | M |
| F-WX-03 | Vorhersage mehrerer Tage (Symbol, Regenwahrscheinlichkeit, Max/Min), Umfang je nach Grösse. | S |

### 2.6 News

| ID | Anforderung | Prio |
|----|-------------|------|
| F-NEWS-01 | Ein RSS/Atom-Feed pro News-Widget mit konfigurierbarer URL, serverseitig abgerufen und 15 Minuten zwischengespeichert. Erster Feed: SRF News `https://www.srf.ch/news/bnf/rss/1646`. | M |
| F-NEWS-02 | Liste mit Titel und Zeit; neuester Artikel mit Bild und Anriss (je nach Grösse); Blättern. | S |

### 2.6a Kalender

| ID | Anforderung | Prio |
|----|-------------|------|
| F-CAL-01 | Ein Kalender pro Kalender-Widget über eine ICS-URL (`https://` oder `webcal://`), serverseitig abgerufen (ohne vergangene Termine) und 15 Minuten zwischengespeichert, im Browser ausgewertet (siehe E-07). Serientermine inkl. Ausnahmen, ganztägige Termine und Zeitzonen werden berücksichtigt; abgesagte Termine nicht angezeigt. | M |
| F-CAL-02 | Die nächsten x Termine (wählbar), nach Tagen gruppiert (Today, Tomorrow, Wochentag) mit Start-/Endzeit und Ort (Link zu Google Maps bzw. Video-Link). Laufende Termine hervorgehoben, bald beginnende mit „in x min“. | S |

### 2.6b ToDo

| ID | Anforderung | Prio |
|----|-------------|------|
| F-TODO-01 | Eigene Ansicht „ToDo“ als fester Tab hinter den Seiten, mit eigener URL (`/?view=todo`, gefiltert z. B. `/?view=todo&tag=Work`). Die Tasks gehören dem Benutzer, nicht einer Seite. | M |
| F-TODO-02 | Ein Task hat einen Titel und optional: Schritte (Checkliste), Notizen (Markdown wie F-NOTE-02), eine URL, ein Fälligkeitsdatum (ohne Uhrzeit) und Tags. Status: offen oder erledigt. | M |
| F-TODO-03 | Schnell erfassen: Eingabefeld über der Liste, Enter legt den Task an. In einer gefilterten Ansicht bzw. im Widget bekommt er die aktiven Tags, damit er sichtbar bleibt. | M |
| F-TODO-04 | Bearbeiten direkt in der Liste: Ein Klick klappt den Task auf (Titel, Datum, URL, Tags, Schritte, Notizen); Änderungen werden sofort gespeichert. | M |
| F-TODO-05 | Reihenfolge: neue Tasks oben, ältere darunter; per Drag & Drop änderbar. Es gibt eine Reihenfolge für alle Tasks – in einer gefilterten Ansicht landet ein verschobener Task relativ zu den sichtbaren. | M |
| F-TODO-06 | Erledigte Tasks stehen in einem eigenen Abschnitt unter der Liste und werden 3 Tage nach dem Abhaken gelöscht. Wieder öffnen setzt sie an ihre alte Stelle. Erledigte Schritte schliessen den Task nicht automatisch ab; angezeigt wird der Fortschritt (z. B. 2/5). | M |
| F-TODO-07 | Überfällige Tasks sind rot, heute fällige hervorgehoben. „Heute“ gilt in der Zeitzone des Browsers. | M |
| F-TODO-08 | Tags: beliebig viele pro Task, aus bestehenden wählen oder neu anlegen; Gross-/Kleinschreibung zählt nicht („work“ wird zu „Work“). Neben der Liste (auf dem iPhone darüber) stehen alle Tags mit der Zahl offener Tasks, dazu „All“ und „No tag“. Gewählte Tags filtern die Liste; mehrere gewählte gelten als *oder*. Tags lassen sich umbenennen (auch zusammenführen) und löschen – für alle Tasks. | M |
| F-TODO-09 | Widget „Tasks“ für die normalen Seiten: offene Tasks mit wählbaren Tags (*oder*, leer = alle) und maximaler Anzahl. Überfällige und heutige zuoberst (nach Datum), danach die übrigen in der eigenen Reihenfolge, auch solche ohne Datum. Abhaken und schnell erfassen im Widget; ein Klick auf den Titel öffnet den Task in der ToDo-Ansicht. | M |

### 2.6c Geburtstage & Jahrestage

| ID | Anforderung | Prio |
|----|-------------|------|
| F-BDAY-01 | Widget „Birthdays“: Die Liste wird in den Widget-Einstellungen in einem Textfeld gepflegt, eine Person pro Zeile im Format `Name;Geburtstag;Jahrestag`. Jede Liste gehört zu ihrem Widget (keine gemeinsame Liste). Der Jahrestag ist bewusst allgemein: je nach Person z. B. Firmeneintritt oder Hochzeitstag. | M |
| F-BDAY-02 | Datumsformat `TT.MM.JJJJ`; das Jahr darf fehlen (`TT.MM.`). Ein Feld darf leer sein (nur Geburtstag, nur Jahrestag), aber nicht beide. Leerzeilen und Zeilen, die mit `#` beginnen, werden ignoriert. Fehlerhafte Zeilen werden übersprungen; das Widget zeigt dann einen Hinweis mit ihrer Anzahl. | M |
| F-BDAY-03 | Anzeige: alle Ereignisse der nächsten x Tage (einstellbar, Standard 7) inkl. heute, nach Datum sortiert und nach Tagen gruppiert (Today, Tomorrow, Wochentag mit Datum, wie F-CAL-02). Ein Eintrag lautet `Emoji Name (Jahre)` ohne weiteren Text: 🎂 für Geburtstag, 🎉 für Jahrestag; „(Jahre)“ nur, wenn das Jahr bekannt ist (Alter bzw. Anzahl Jahre). Heute ist hervorgehoben. | M |
| F-BDAY-04 | Steht im Zeitraum nichts an, wird das nächste Ereignis genannt (z. B. „Nothing in the next 7 days. Next: 🎂 Ben, 3 Nov“). Ein 29. Februar erscheint in Nicht-Schaltjahren am 28. Februar. „Heute“ gilt in der Zeitzone des Browsers; um Mitternacht aktualisiert sich das Widget von selbst. | S |

### 2.6d Raumklima

| ID | Anforderung | Prio |
|----|-------------|------|
| F-CLIM-01 | Raumsensoren (z. B. Oxocard Science+) in den Einstellungen anlegen, umbenennen und löschen, mehrere pro Konto (ein Sensor pro Raum). Jeder Sensor bekommt einen eigenen Schlüssel, der nur beim Anlegen bzw. Erneuern einmal angezeigt wird; gespeichert ist nur sein Hash. Löschen entfernt alle Messungen. | M |
| F-CLIM-02 | Der Sensor schickt alle 5 Minuten CO₂ (ppm), Temperatur (°C) und relative Feuchte (%) per HTTPS-POST an `/api/climate/readings` (`Authorization: Bearer <Schlüssel>`, JSON-Body, jeder Wert optional). Den Zeitpunkt setzt der Server. Messungen weniger als 1 Minute nach der letzten werden abgelehnt. Antwort bei Erfolg: 200 (die Oxocard wertet nur 200 als Erfolg). | M |
| F-CLIM-03 | Widget „Room climate“: aktuelle Werte eines Sensors; CO₂ mit Stufe als Punkt und Wort (bis 550 ppm Excellent, bis 1000 Good, bis 1600 Ventilate, darüber Poor – wie auf der Oxocard). Verlauf einer Kennzahl (Klick auf ihren Wert) über 6 h, 24 h (Einzelwerte) oder 7 Tage (Stundenmittel), mit Fadenkreuz und Tooltip; Lücken unterbrechen die Linie. Grösse S nur Werte, M/L mit Verlauf. Hinweis, wenn seit 15 Minuten keine Messung kam. Aktualisiert sich alle 5 Minuten. | M |
| F-CLIM-04 | Öffentlicher Lesezugriff ohne Anmeldung: `GET /api/climate/public/<sensor-id>?hours=6\|24\|168` liefert denselben Verlauf wie das Widget (für den Familienkalender auf dem E-Ink-Display). Die Sensor-ID ist der Zugang; wer sie kennt, sieht die Messwerte. | M |

Das Programm für die Oxocard liegt in `devices/oxocard/room-climate.py` (NanoPy).

### 2.6e Einkaufsliste (Zettel)

| ID | Anforderung | Prio |
|----|-------------|------|
| F-ZET-01 | In den Einstellungen das eigene Konto der Einkaufslisten-App [Zettel](https://www.zettel-app.com) verbinden (Anmeldung bei Zettel) und wieder trennen. Die Verbindung gilt für alle Geräte. | M |
| F-ZET-02 | Widget „Zettel“: In den Widget-Einstellungen eine Einkaufsliste wählen (ohne Checklisten). | M |
| F-ZET-03 | Das Widget zeigt die offenen Artikel kompakt auf je einer Zeile, sortiert nach Abteilung, mit Menge und Notiz (gekürzt; ganz und mit Abteilung im Tooltip, ohne Maus umgebrochen). Breite Widgets zeigen zwei Spalten; ab 20 Artikeln ist der Rest eingeklappt. Aktualisiert sich jede Minute und beim Zurückkehren zum Tab. | M |
| F-ZET-04 | Artikel im Widget abhaken; 2,5 Sekunden lang per Klick rückgängig. Gilt sofort für den ganzen Haushalt. | M |
| F-ZET-05 | Neue Artikel im Widget auf die Liste setzen. | Später |

### 2.7 Suche

| ID | Anforderung | Prio |
|----|-------------|------|
| F-SRCH-01 | Suchfeld fest in der Kopfzeile (kein Widget), auf allen Seiten und auch im Bearbeiten-Modus und in der ToDo-Ansicht. In den Einstellungen ein- und ausschaltbar, mit wählbarer Suchmaschine (Google, DuckDuckGo, Startpage); Standard für neue Konten: Google. | M |
| F-SRCH-02 | Tastaturkürzel `/` setzt den Cursor ins Suchfeld. | S |
| F-SRCH-03 | Ab 3 Spalten steht die Suche fest in der Mitte zwischen Seiten-Tabs und Menü und verschiebt sich auch beim Bearbeiten nicht; auf kleineren Bildschirmen steht sie in einer eigenen Zeile über die volle Breite. Die E-Mail-Adresse steht dafür in den Einstellungen statt in der Menüleiste. | S |

### 2.8 Darstellung

| ID | Anforderung | Prio |
|----|-------------|------|
| F-UI-01 | Drei Themes zur Auswahl: **Light**, **Dark** und **Terminal** (grün auf schwarz, Monospace, darf nerdy sein – z. B. Prompt-Titel, blinkender Cursor). Das Theme wird manuell gewählt, nicht automatisch aus der System-Einstellung. Dark und Terminal ignorieren Widget-Farben. Zusätzlich (Test): **Winter** mit fallenden Schneeflocken und Eiszapfen. | S |
| F-UI-02 | Als Hintergrund ein eigenes Bild hochladen oder zufällige Landschaftsvideos wählen (ohne Ton, bei jedem Öffnen ein anderes). Beim Wechsel zu den Videos bleibt das Bild gespeichert. Wer im System „Bewegung reduzieren“ eingestellt hat, sieht nur das Vorschaubild des Videos. | S |
| F-UI-03 | Die Oberfläche ist auf Englisch. | M |
| F-UI-04 | Die Einstellungen sind in Bereiche geteilt (Appearance, Search, Sensors, Zettel, Backup, Account); angezeigt wird nur der gewählte. Navigation rechts, auf schmalen Bildschirmen oben. | S |

### 2.8a Backup

| ID | Anforderung | Prio |
|----|-------------|------|
| F-BAK-01 | In den Einstellungen alles eines Kontos als JSON-Datei herunterladen: Seiten, Widgets, Bookmarks, alle Tasks (auch erledigte), Theme, Suche, Art des Hintergrunds und Hintergrundbild (als Base64). Ohne E-Mail, Passwort und Sitzungen; ohne interne IDs; ohne Sensoren und Messungen (zu gross, Schlüssel nicht übertragbar) und ohne die Verbindung zu Zettel – ein Restore lässt sie unverändert. Ein Hinweis warnt, dass die Datei private Links (z. B. Kalender-Adressen) enthält. | S |
| F-BAK-02 | Eine solche Datei wieder einspielen, auch in ein anderes Konto. Sie **ersetzt** alles (nach Rückfrage), nichts wird zusammengeführt. Die Datei wird vollständig geprüft, bevor etwas gelöscht wird; das Ersetzen läuft als eine Transaktion. Die Datei trägt eine Formatversion, damit spätere Versionen ältere Dateien umwandeln können. | S |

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

**Vorerst nicht (eventuell später):** Tooltip/Beschreibung bei Bookmarks, Import von Bookmarks, Bookmarks zwischen Widgets verschieben, weitere Widgets (Uhr, …), bei Tasks: Wiederholungen, Erinnerungen, Prioritäten, Tag-Farben, Tasks im Kalender oder in der Suche, Suchvorschläge und Bookmark-Suche im Suchfeld, Installation als Web-App (PWA) und Offline-Anzeige, mehrere Hintergrundbilder.

## 5. Technische Entscheidungen

| # | Thema | Entscheidung | Begründung |
|---|-------|--------------|------------|
| E-01 | Hosting | **Cloudflare Pages (klassisch)**, Projekt `vti-home`: Frontend und API (Pages Functions). Ein separater **Worker** für Cron-Jobs erst, wenn nötig (Watcher); News werden beim Abruf geladen und zwischengespeichert. **D1** als Datenbank, auch für das Hintergrundbild (im Browser auf max. 2560 px / 1 MB verkleinert). R2 erst, wenn grössere Dateien nötig werden (R2 verlangt eine hinterlegte Zahlungsmethode). | Gratis, schnell, kaum Wartung. Verglichen mit Cloudflare Workers, Azure Static Web Apps und Azure Container Apps. |
| E-02 | Domain & DNS | DNS bleibt bei Hosttech. CNAME `home.vti.earth` → `vti-home.pages.dev` (erst anlegen, nachdem die Domain im Pages-Dashboard eingetragen ist). | Workers-Domains bräuchten Cloudflare-DNS. Pages wird nicht abgeschaltet, bekommt aber keine neuen Funktionen; der Code bleibt auf Workers übertragbar. |
| E-03 | Tech-Stack | TypeScript, React + Vite (Frontend), [Hono](https://hono.dev) (API), [dnd-kit](https://dndkit.com) (Drag & Drop), [Drizzle](https://orm.drizzle.team) (Datenbankzugriff und Migrationen für D1), [react-markdown](https://github.com/remarkjs/react-markdown) (Notizen) und [ical.js](https://github.com/kewisch/ical.js) (Kalender), beide erst bei Bedarf geladen. | Verbreitet, leichtgewichtig, laufen auf Cloudflare; Hono läuft auf Pages und Workers gleich. |
| E-04 | Wetter | [Open-Meteo](https://open-meteo.com) inkl. Orts-Suche. | Kostenlos, kein API-Key, nutzt u. a. das MeteoSchweiz-Modell. |
| E-05 | E-Mail-Versand | [Resend](https://resend.com), Absender `noreply@vti.earth`. DNS-Einträge bei Hosttech (Subdomain `send`, `resend._domainkey`) – berühren die Office-365-Einträge nicht. API-Key als Pages-Secret. | Gratis-Bereich reicht, einfache Integration. |
| E-06 | Icons | [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Logos, Apache-2.0) und [Lucide](https://lucide.dev) (Symbole, ISC). Über die eigene API geladen und im Cloudflare-Cache gehalten. Keine automatischen Vorschläge, kein eigener Upload. | Logos für Geräte/Apps plus allgemeine Symbole für alles ohne Logo; Lucide-Symbole übernehmen die Theme-Farbe. |
| E-07 | Kalender | ICS-Dateien holt die API ab, entfernt vergangene Termine mit einem Textfilter und speichert sie 15 Minuten in D1. Serientermine rechnet der Browser mit ical.js aus. | Grosse Outlook-Kalender (~1 MB, über 100 Serien) brauchen dafür 60–120 ms CPU; Pages Functions im Gratis-Plan erlauben 10 ms. Der Abruf bleibt auf dem Server (CORS, Cache). |
| E-08 | ToDo | Eine Tabelle `tasks` pro Benutzer; Tags und Schritte als JSON-Spalten am Task (keine eigenen Tabellen). Der Browser lädt alle Tasks auf einmal und filtert selbst. Erledigte Tasks löscht die API beim Laden der Liste, wenn sie älter als 3 Tage sind – ohne Cron-Job. | Bei einer persönlichen Liste (einige hundert Tasks) einfach und schnell; Tag-Statistik und Filter brauchen keine Abfragen. |
| E-09 | Raumklima | Messungen in D1 (Tabelle `climate_readings`, eine Zeile pro Messung, Index auf Sensor und Zeit), nicht in Azure oder Neon. Stundenmittel rechnet SQLite bei der Abfrage. | Etwa 290 Zeilen pro Tag und Sensor – weit unter den Gratis-Grenzen von D1. Keine zweite Plattform, kein Kaltstart (Neon Free), Auswertung im selben Projekt. |
| E-10 | Zettel | Anbindung über den MCP-Server von Zettel mit einem eigenen kleinen Client (`server/lib/mcp.ts`), ohne SDK. OAuth mit PKCE; Home registriert sich bei jedem Verbinden selbst als App. Tokens liegen mit AES-GCM verschlüsselt in D1 (Schlüssel: Secret `TOKEN_KEY`). Eine Sperre in D1 sorgt dafür, dass nur eine Anfrage die Tokens erneuert. | Zettel (noch Vorschau) bietet keine andere Schnittstelle, und nur Vollzugriff statt Leserecht. Refresh-Tokens können einmalig sein; ohne Sperre könnten gleichzeitige Anfragen die Verbindung trennen. |

## 6. Offene Fragen

Können während der Umsetzung geklärt werden.

- O-02 Reicht das CPU-Limit des Gratis-Plans (10 ms pro Anfrage) für das Passwort-Hashing? Lokal gemessen: ca. 9 ms; auf Cloudflare liefen erste Logins ohne Abbruch. Im Betrieb beobachten; sonst Workers Paid (5 $/Monat).
- O-03 Aufräumen: Abgelaufene Sitzungen, E-Mail-Links, Rate-Limit-Zähler und Konten ohne Bestätigung bleiben liegen. Später per Cron-Worker regelmässig löschen.
