import { eq } from "drizzle-orm";
import { Hono } from "hono";
import ICAL from "ical.js";
import { z } from "zod";
import type { CalendarEvent } from "../../shared/widgets";
import { feedCache } from "../db/schema";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { query } from "../lib/validate";

/** Kalender werden höchstens alle 15 Minuten neu geladen, wie die News-Feeds. */
const MAX_AGE_MS = 15 * 60 * 1000;
/** So weit voraus und so viele Termine werden geliefert; das Widget zeigt davon die ersten x. */
const HORIZON_MS = 180 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 100;
/** Schutz vor sehr alten täglichen Serien: so viele Wiederholungen werden höchstens durchlaufen. */
const MAX_ITERATIONS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const calendarRoutes = new Hono<AppEnv>().use(requireUser).get(
  "/",
  query(
    z.object({
      url: z.url({ protocol: /^(https?|webcal)$/ }).max(2000),
      /** Zeitzone des Browsers, für Termine ohne Zeitzone ("floating") und ganztägige. */
      tz: z.string().max(64).refine(isTimeZone).default("UTC"),
    }),
  ),
  async (c) => {
    const { url, tz } = c.req.valid("query");
    const httpUrl = url.replace(/^webcal:/i, "https:");
    // Im Cache-Schlüssel steht die Zeitzone, weil ganztägige Termine davon abhängen.
    const key = `ics:${tz}:${httpUrl}`;
    const cached = await c.var.db.select().from(feedCache).where(eq(feedCache.url, key)).get();
    if (cached && Date.now() - cached.fetchedAt.getTime() < MAX_AGE_MS)
      return c.json({ events: cached.items as CalendarEvent[] });

    try {
      const res = await fetch(httpUrl, {
        headers: { Accept: "text/calendar, */*;q=0.5" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const events = upcomingEvents(await res.text(), tz, new Date());
      await c.var.db
        .insert(feedCache)
        .values({ url: key, fetchedAt: new Date(), items: events })
        .onConflictDoUpdate({ target: feedCache.url, set: { fetchedAt: new Date(), items: events } });
      return c.json({ events });
    } catch (err) {
      console.warn(`Calendar ${httpUrl}: ${err}`);
      // Lieber veraltete Termine zeigen als gar keine; das Widget blendet vergangene aus.
      if (cached) return c.json({ events: cached.items as CalendarEvent[] });
      return c.json({ error: "calendar_unavailable" }, 502);
    }
  },
);

/** Alle Termine, die noch nicht vorbei sind und in den nächsten 180 Tagen beginnen – inkl. Serien. */
export function upcomingEvents(ics: string, tz: string, now: Date): CalendarEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  const from = now.getTime();
  const until = from + HORIZON_MS;
  const result: (CalendarEvent & { sort: number })[] = [];

  const all = root.getAllSubcomponents("vevent");
  // Geänderte Einzeltermine einer Serie (RECURRENCE-ID), nach UID. ICAL.Event würde sie sonst
  // für jeden Termin im ganzen Kalender suchen – bei grossen Kalendern viel zu langsam.
  const exceptions = new Map<string, ICAL.Component[]>();
  for (const comp of all) {
    if (!comp.hasProperty("recurrence-id")) continue;
    const uid = String(comp.getFirstPropertyValue("uid") ?? "");
    exceptions.set(uid, [...(exceptions.get(uid) ?? []), comp]);
  }

  for (const comp of all) {
    // Ausnahmen werden über ihre Serie ausgegeben.
    if (comp.hasProperty("recurrence-id")) continue;
    if (String(comp.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") continue;
    // Schnelltest für vergangene Einzeltermine (die meisten in alten Kalendern): ohne ICAL.Event.
    const recurring = comp.hasProperty("rrule") || comp.hasProperty("rdate");
    const roughEnd = comp.getFirstPropertyValue("dtend") ?? comp.getFirstPropertyValue("dtstart");
    if (!recurring && roughEnd instanceof ICAL.Time && roughEnd.toUnixTime() * 1000 < from - 2 * DAY_MS)
      continue;
    const uid = String(comp.getFirstPropertyValue("uid") ?? "");
    const event = new ICAL.Event(comp, { exceptions: exceptions.get(uid) ?? [] });
    if (!event.startDate) continue;

    const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
      const s = toMs(start, item, tz);
      const e = Math.max(toMs(end, item, tz), s);
      if (s >= until || e <= from) return;
      if (String(item.component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED")
        return;
      const allDay = start.isDate;
      result.push({
        id: `${item.uid ?? ""}|${start.toString()}`,
        title: oneLine(item.summary) || "(No title)",
        start: allDay ? dateOnly(start) : new Date(s).toISOString(),
        end: allDay ? dateOnly(end) : new Date(e).toISOString(),
        allDay,
        location: oneLine(item.location),
        url: /^https?:\/\//.test(String(item.component.getFirstPropertyValue("url") ?? ""))
          ? String(item.component.getFirstPropertyValue("url"))
          : null,
        sort: s,
      });
    };

    if (!event.isRecurring()) {
      add(event, event.startDate, event.endDate);
      continue;
    }

    const it = event.iterator();
    for (let i = 0, next = it.next(); next && i < MAX_ITERATIONS; i++, next = it.next()) {
      // Grobe Vorprüfung am Serienbeginn; die genaue Zeit kommt aus den Details (Ausnahmen).
      if (toMs(next, event, tz) >= until) break;
      const details = event.getOccurrenceDetails(next);
      add(details.item, details.startDate, details.endDate);
    }
  }

  result.sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
  return result.slice(0, MAX_EVENTS).map(({ sort: _, ...event }) => event);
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
