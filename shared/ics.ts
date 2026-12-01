import ICAL from "ical.js";
import { dropPastEvents } from "./icsFilter";
import type { CalendarEvent } from "./widgets";

/**
 * Auswertung von iCalendar-Dateien (ICS). Läuft im Browser: Serien auszurechnen kostet bei
 * grossen Kalendern (Outlook/Exchange) mehr CPU, als ein Cloudflare-Worker im Gratis-Plan hat.
 * Der Server holt die Datei nur ab und entfernt vergangene Termine (dropPastEvents).
 */

/** So viele Termine werden geliefert (= höchste Anzahl in den Widget-Einstellungen), gesucht in wachsenden Zeiträumen. */
const MAX_EVENTS = 30;
const HORIZON_DAYS = [14, 60, 180];
/** Schutz vor sehr alten täglichen Serien: so viele Wiederholungen werden höchstens durchlaufen. */
const MAX_ITERATIONS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Die nächsten Termine (höchstens MAX_EVENTS), inkl. Serien. tz: Zeitzone des Browsers, für
 * Termine ohne Zeitzone ("floating") und ganztägige. Gerechnet wird zuerst nur zwei
 * Wochen voraus und erst bei zu wenigen Terminen weiter – Serien auszurechnen ist der teuerste Teil.
 */
export function upcomingEvents(ics: string, tz: string, now: Date): CalendarEvent[] {
  const from = now.getTime();
  // Der Server hat schon gefiltert, aber evtl. vor bis zu 15 Minuten (Cache) – kostet kaum etwas.
  const root = new ICAL.Component(ICAL.parse(dropPastEvents(ics, from - 2 * DAY_MS)));
  const all = root.getAllSubcomponents("vevent");

  // Geänderte Einzeltermine einer Serie (RECURRENCE-ID), nach UID. ICAL.Event würde sie sonst
  // für jeden Termin im ganzen Kalender suchen – bei grossen Kalendern viel zu langsam.
  const exceptions = new Map<string, ICAL.Component[]>();
  for (const comp of all) {
    if (!comp.hasProperty("recurrence-id")) continue;
    const uid = String(comp.getFirstPropertyValue("uid") ?? "");
    exceptions.set(uid, [...(exceptions.get(uid) ?? []), comp]);
  }

  const events: ICAL.Event[] = [];
  for (const comp of all) {
    // Ausnahmen werden über ihre Serie ausgegeben.
    if (comp.hasProperty("recurrence-id") || isCancelled(comp)) continue;
    const uid = String(comp.getFirstPropertyValue("uid") ?? "");
    const event = new ICAL.Event(comp, { exceptions: exceptions.get(uid) ?? [] });
    if (event.startDate) events.push(event);
  }

  for (const days of HORIZON_DAYS) {
    const found = collect(events, from, from + days * DAY_MS, tz);
    if (found.length >= MAX_EVENTS || days === HORIZON_DAYS.at(-1)) {
      found.sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
      return found.slice(0, MAX_EVENTS).map(({ sort: _, ...event }) => event);
    }
  }
  return [];
}

/** Alle Termine, die nach `from` enden und vor `until` beginnen. */
function collect(events: ICAL.Event[], from: number, until: number, tz: string) {
  const result: (CalendarEvent & { sort: number })[] = [];
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const s = toMs(start, item, tz);
    const e = Math.max(toMs(end, item, tz), s);
    if (s >= until || e <= from || isCancelled(item.component)) return;
    const allDay = start.isDate;
    const url = String(item.component.getFirstPropertyValue("url") ?? "");
    result.push({
      id: `${item.uid ?? ""}|${start.toString()}`,
      title: oneLine(item.summary) || "(No title)",
      start: allDay ? dateOnly(start) : new Date(s).toISOString(),
      end: allDay ? dateOnly(end) : new Date(e).toISOString(),
      allDay,
      location: oneLine(item.location),
      url: /^https?:\/\//.test(url) ? url : null,
      sort: s,
    });
  };

  for (const event of events) {
    if (!event.isRecurring()) {
      add(event, event.startDate, event.endDate);
      continue;
    }
    const it = event.iterator(fastForward(event, from));
    for (let i = 0, next = it.next(); next && i < MAX_ITERATIONS; i++, next = it.next()) {
      // Grobe Vorprüfung am Serienbeginn; die genaue Zeit kommt aus den Details (Ausnahmen).
      const ms = toMs(next, event, tz);
      if (ms >= until) break;
      // Klar vergangene Termine ohne Ausnahmen brauchen keine (teuren) Details.
      if (ms < from - 7 * DAY_MS && !hasExceptions(event)) continue;
      const details = event.getOccurrenceDetails(next);
      add(details.item, details.startDate, details.endDate);
    }
  }
  return result;
}

const hasExceptions = (event: ICAL.Event) =>
  Object.keys((event as unknown as { exceptions: object }).exceptions).length > 0;

const isCancelled = (comp: ICAL.Component) =>
  String(comp.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED";

/**
 * Startpunkt für die Expansion einer Serie. ical.js beginnt sonst beim allerersten Termin –
 * bei einer wöchentlichen Serie seit Jahren sind das Hunderte Schritte. Einfache Serien ohne COUNT
 * (täglich; wöchentlich; monatlich am selben Tag; jährlich am selben Datum) werden darum um ganze
 * Intervalle bis kurz vor heute verschoben; Wochentag, Uhrzeit (auch über Sommerzeit) und
 * Ausnahmen bleiben gleich. Komplexere Regeln (z. B. "jeden 2. Mittwoch") laufen ab Beginn.
 */
function fastForward(event: ICAL.Event, from: number): ICAL.Time | undefined {
  const comp = event.component;
  const rule = comp.getFirstPropertyValue("rrule");
  if (!(rule instanceof ICAL.Recur) || comp.getAllProperties("rrule").length > 1) return;
  if (comp.hasProperty("rdate") || rule.count) return;

  const start = event.startDate;
  const parts: Record<string, (number | string)[] | undefined> = rule.parts ?? {};
  const keys = Object.keys(parts);
  // Nur Regeln, bei denen jeder um ganze Intervalle verschobene Start selbst ein Termin ist.
  const only = (allowed: string[]) => keys.every((k) => allowed.includes(k));
  const is = (key: string, value: number | string) => {
    const v = parts[key];
    return !v || (v.length === 1 && v[0] === value);
  };
  const weekday = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][start.dayOfWeek() - 1]!;
  const ok =
    (rule.freq === "DAILY" && keys.length === 0) ||
    (rule.freq === "WEEKLY" && only(["BYDAY"]) && (!parts.BYDAY || (parts.BYDAY as string[]).includes(weekday))) ||
    (rule.freq === "MONTHLY" && only(["BYMONTHDAY"]) && is("BYMONTHDAY", start.day) && start.day <= 28) ||
    (rule.freq === "YEARLY" &&
      only(["BYMONTH", "BYMONTHDAY"]) &&
      is("BYMONTH", start.month) &&
      is("BYMONTHDAY", start.day) &&
      !(start.month === 2 && start.day === 29));
  if (!ok) return;

  // Ziel: ein Intervall plus Dauer plus Reserve (laufende Termine, Zeitzonen) vor heute.
  const interval = rule.interval || 1;
  const startMs = start.toJSDate().getTime();
  const durationDays = Math.ceil((event.endDate.toJSDate().getTime() - startMs) / DAY_MS);
  const periodDays = interval * { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[rule.freq as "DAILY"];
  const target = from - (durationDays + 2 + periodDays) * DAY_MS;
  if (target <= startMs) return;

  const next = start.clone();
  if (rule.freq === "DAILY" || rule.freq === "WEEKLY") {
    const period = interval * (rule.freq === "DAILY" ? 1 : 7);
    next.adjust(Math.floor((target - startMs) / DAY_MS / period) * period, 0, 0, 0);
  } else {
    const t = new Date(target);
    const months = (t.getUTCFullYear() - start.year) * 12 + (t.getUTCMonth() + 1 - start.month);
    const steps = Math.floor(months / (rule.freq === "YEARLY" ? 12 * interval : interval));
    if (steps <= 0) return;
    const total = start.month - 1 + steps * interval * (rule.freq === "YEARLY" ? 12 : 1);
    next.year = start.year + Math.floor(total / 12);
    next.month = (total % 12) + 1;
  }
  return next;
}

/**
 * Zeitpunkt in Millisekunden. Zeiten mit VTIMEZONE oder in UTC rechnet ical.js selbst um;
 * "floating" Zeiten und ganztägige Termine gelten in der TZID des Termins (falls bekannt)
 * oder in der Zeitzone des Browsers.
 */
function toMs(time: ICAL.Time, item: ICAL.Event, tz: string) {
  if (time.zone !== ICAL.Timezone.localTimezone && !time.isDate) return time.toUnixTime() * 1000;
  const tzid = item.component.getFirstProperty("dtstart")?.getParameter("tzid");
  const zone = typeof tzid === "string" && isTimeZone(tzid) ? tzid : tz;
  return zonedToUtc(time, zone);
}

/** Lokale Uhrzeit in einer IANA-Zeitzone → UTC (zweimal korrigiert, wegen Sommerzeit). */
function zonedToUtc(t: ICAL.Time, tz: string) {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  let utc = wall - offset(wall, tz);
  utc = wall - offset(utc, tz);
  return utc;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Abstand der Zeitzone zu UTC im angegebenen Moment, in Millisekunden. */
function offset(ms: number, tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  const local = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return local - Math.floor(ms / 1000) * 1000;
}

function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateOnly = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;
const oneLine = (s: unknown) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
