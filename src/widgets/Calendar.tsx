import { useEffect, useState } from "react";
import type { CalendarEvent, WidgetOf } from "../../shared/widgets";
import { api } from "../api";
import { useInterval } from "./useInterval";

const REFRESH_MS = 15 * 60 * 1000;
/** "in 25 min" wird nur für Termine angezeigt, die innerhalb dieser Zeit beginnen. */
const SOON_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

type Occurrence = CalendarEvent & { startMs: number; endMs: number };

/** Die nächsten x Termine aus einem ICS-/webcal-Kalender, nach Tagen gruppiert. */
export function CalendarWidget({ widget }: { widget: WidgetOf<"calendar"> }) {
  const { url, count } = widget.config;
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Jede Minute neu zeichnen: "jetzt", "in 5 min" und vergangene Termine ausblenden.
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), 60 * 1000);

  const load = () => {
    if (!url) return;
    // ical.js erst laden, wenn ein Kalender-Widget auf der Seite ist.
    Promise.all([api<{ ics: string }>(`/calendar?url=${encodeURIComponent(url)}`), import("../../shared/ics")])
      .then(([r, ics]) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        setEvents(ics.upcomingEvents(r.ics, tz, new Date()));
        setFailed(false);
        setNow(Date.now());
      })
      .catch((err) => {
        console.warn("Calendar:", err);
        setFailed(true);
      });
  };
  useEffect(() => {
    setEvents(null);
    setFailed(false);
    load();
  }, [url]);
  useInterval(load, REFRESH_MS);

  if (!url) return <p className="hint">Add a calendar URL (ICS or webcal) in the widget settings.</p>;
  if (failed && !events) return <p className="hint">This calendar could not be loaded.</p>;
  if (!events) return <p className="hint">Loading…</p>;

  const upcoming = events
    .map(withTimes)
    .filter((e) => e.endMs > now)
    .slice(0, count);
  if (upcoming.length === 0) return <p className="hint">No upcoming events.</p>;

  return (
    <div className="calendar">
      {groupByDay(upcoming, now).map(({ day, items }) => (
        <section className="cal-day" key={day}>
          <h3 className="cal-day-label">
            <span>{dayLabel(day, now)}</span>
            <span className="muted">{shortDate(day)}</span>
          </h3>
          <ul>
            {items.map((e) => (
              <EventRow key={e.id} event={e} now={now} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EventRow({ event: e, now }: { event: Occurrence; now: number }) {
  const ongoing = e.startMs <= now && now < e.endMs;
  const startsIn = e.startMs - now;
  const multiDay = e.endMs > e.startMs && !sameDay(e.startMs, e.endMs - 1);

  return (
    <li className={`cal-event${ongoing ? " now" : ""}`}>
      <div className="cal-time">
        {e.allDay ? (
          <span className="muted">All day</span>
        ) : ongoing && !sameDay(e.startMs, now) ? (
          <span className="muted">since {shortDate(e.startMs)}</span>
        ) : (
          <>
            <strong>{clock(e.startMs)}</strong>
            {!multiDay && e.endMs > e.startMs && <span className="muted">{clock(e.endMs)}</span>}
          </>
        )}
        {multiDay && <span className="muted">until {untilLabel(e)}</span>}
      </div>
      <div className="cal-body">
        <div className="cal-title">
          {e.url ? (
            <a href={e.url} target="_blank" rel="noopener noreferrer">
              {e.title}
            </a>
          ) : (
            <span>{e.title}</span>
          )}
          {ongoing && !e.allDay && <span className="cal-badge">now</span>}
          {!e.allDay && startsIn > 0 && startsIn <= SOON_MS && (
            <span className="cal-badge soon">in {Math.max(1, Math.round(startsIn / 60000))} min</span>
          )}
        </div>
        {e.location && <Location text={e.location} />}
      </div>
    </li>
  );
}

/** Ort mit Link: Adressen öffnen Google Maps, Video-Links (Zoom, Teams, …) sich selbst. */
function Location({ text }: { text: string }) {
  const isLink = /^https?:\/\/\S+$/.test(text);
  const href = isLink ? text : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
  const label = isLink ? new URL(text).hostname.replace(/^www\./, "") : text;
  return (
    <a className="cal-location" href={href} target="_blank" rel="noopener noreferrer" title={text}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {isLink ? (
          <>
            <path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 11" />
            <rect x="2" y="6" width="14" height="12" rx="2" />
          </>
        ) : (
          <>
            <path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0" />
            <circle cx="12" cy="10" r="3" />
          </>
        )}
      </svg>
      <span>{label}</span>
    </a>
  );
}

/** Ganztägige Termine ("2026-12-03") gelten ab Mitternacht in der Zeitzone des Browsers. */
function withTimes(e: CalendarEvent): Occurrence {
  const toMs = (s: string) => {
    if (!e.allDay) return new Date(s).getTime();
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y!, m! - 1, d!).getTime();
  };
  return { ...e, startMs: toMs(e.start), endMs: toMs(e.end) };
}

/** Gruppiert nach Starttag; Termine, die schon vor heute begonnen haben, stehen unter "Today". */
function groupByDay(events: Occurrence[], now: number) {
  const today = startOfDay(now);
  const groups: { day: number; items: Occurrence[] }[] = [];
  for (const e of events) {
    const day = Math.max(startOfDay(e.startMs), today);
    const group = groups.find((g) => g.day === day);
    if (group) group.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return groups.sort((a, b) => a.day - b.day);
}

export const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);

/** "Today", "Tomorrow", innerhalb einer Woche "Wednesday", sonst "Wed". */
export function dayLabel(day: number, now: number) {
  const diff = Math.round((day - startOfDay(now)) / DAY_MS);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return new Date(day).toLocaleDateString("en-GB", { weekday: diff < 7 ? "long" : "short" });
}

/** "3 Dec", in einem anderen Jahr "3 Jan 2027". */
export function shortDate(ms: number) {
  const d = new Date(ms);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Ende eines mehrtägigen Termins: ganztägig ist das Ende exklusiv, also ein Tag früher. */
function untilLabel(e: Occurrence) {
  const last = e.allDay ? e.endMs - DAY_MS / 2 : e.endMs;
  const date = new Date(last).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return e.allDay ? date : `${date}, ${clock(e.endMs)}`;
}
