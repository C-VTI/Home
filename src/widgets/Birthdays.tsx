import { useState } from "react";
import type { WidgetOf } from "../../shared/widgets";
import { DAY_MS, dayLabel, shortDate, startOfDay } from "./Calendar";
import { useInterval } from "./useInterval";

type Kind = "birthday" | "anniversary";
/** Ein Datum aus der Liste; year = null, wenn nur "TT.MM." angegeben ist. */
type DateOfYear = { day: number; month: number; year: number | null };
type Entry = { name: string; kind: Kind; date: DateOfYear };
/** Das nächste Vorkommen eines Eintrags ab heute. */
type Occurrence = Entry & { dayMs: number; years: number | null };

const emoji: Record<Kind, string> = { birthday: "🎂", anniversary: "🎉" };

/** Geburtstage und Jahrestage der nächsten x Tage, nach Tagen gruppiert (F-BDAY-01 bis 04). */
export function BirthdaysWidget({ widget }: { widget: WidgetOf<"birthdays"> }) {
  const { text, days } = widget.config;
  // Jede Minute prüfen, damit nach Mitternacht der neue Tag gilt.
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), 60 * 1000);

  const { entries, invalid } = parseList(text);
  const invalidHint = invalid > 0 && (
    <p className="hint">
      {invalid === 1 ? "1 line" : `${invalid} lines`} could not be read (format: Name;DD.MM.YYYY;DD.MM.YYYY, year optional: DD.MM.).
    </p>
  );

  if (entries.length === 0)
    return invalidHint || <p className="hint">Add birthdays and anniversaries in the widget settings.</p>;

  const today = startOfDay(now);
  const all = entries.map((e) => nextOccurrence(e, today)).sort((a, b) => a.dayMs - b.dayMs);
  const upcoming = all.filter((o) => o.dayMs - today <= days * DAY_MS);

  if (upcoming.length === 0) {
    const next = all[0]!;
    return (
      <>
        <p className="hint">
          Nothing in the next {days} {days === 1 ? "day" : "days"}. Next: {label(next)}, {shortDate(next.dayMs)}
        </p>
        {invalidHint}
      </>
    );
  }

  return (
    <div className="calendar">
      {groupByDay(upcoming).map(({ day, items }) => (
        <section className="cal-day" key={day}>
          <h3 className="cal-day-label">
            <span>{dayLabel(day, now)}</span>
            <span className="muted">{shortDate(day)}</span>
          </h3>
          <ul>
            {items.map((o, i) => (
              <li key={i} className={`bday${day === today ? " today" : ""}`}>
                {label(o)}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {invalidHint}
    </div>
  );
}

/** "🎂 Anna (41)"; ohne bekanntes Jahr nur "🎂 Anna". */
function label(o: Occurrence) {
  return `${emoji[o.kind]} ${o.name}${o.years ? ` (${o.years})` : ""}`;
}

/**
 * Liest "Name;Geburtstag;Jahrestag", eine Person pro Zeile. Leere Zeilen und Zeilen mit "#"
 * am Anfang zählen nicht; Zeilen ohne Namen, ohne gültiges Datum oder mit einem ungültigen
 * Datum werden als fehlerhaft gezählt.
 */
export function parseList(text: string): { entries: Entry[]; invalid: number } {
  const entries: Entry[] = [];
  let invalid = 0;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [name = "", birthday = "", anniversary = "", ...rest] = line.split(";").map((f) => f.trim());
    const b = birthday ? parseDate(birthday) : null;
    const a = anniversary ? parseDate(anniversary) : null;
    const ok =
      name &&
      rest.every((f) => !f) &&
      (birthday || anniversary) &&
      (!birthday || b) &&
      (!anniversary || a);
    if (!ok) {
      invalid++;
      continue;
    }
    if (b) entries.push({ name, kind: "birthday", date: b });
    if (a) entries.push({ name, kind: "anniversary", date: a });
  }
  return { entries, invalid };
}

/** "14.03.1985", "14.3.1985", "14.03." oder "14.03"; null, wenn es den Tag nicht gibt. */
function parseDate(s: string): DateOfYear | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.?(\d{4})?$/.exec(s);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3] ? Number(m[3]) : null;
  // Ohne Jahr ein Schaltjahr annehmen, damit der 29.02. gültig ist.
  const d = new Date(year ?? 2000, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return { day, month, year };
}

/** Nächstes Vorkommen ab heute; der 29.02. fällt in Nicht-Schaltjahren auf den 28.02. */
function nextOccurrence(e: Entry, today: number): Occurrence {
  const thisYear = new Date(today).getFullYear();
  const inYear = (y: number) => {
    const leap = new Date(y, 1, 29).getMonth() === 1;
    const day = e.date.month === 2 && e.date.day === 29 && !leap ? 28 : e.date.day;
    return new Date(y, e.date.month - 1, day).getTime();
  };
  let year = thisYear;
  let dayMs = inYear(year);
  if (dayMs < today) dayMs = inYear(++year);
  const years = e.date.year !== null && year > e.date.year ? year - e.date.year : null;
  return { ...e, dayMs, years };
}

function groupByDay(items: Occurrence[]) {
  const groups: { day: number; items: Occurrence[] }[] = [];
  for (const o of items) {
    const last = groups[groups.length - 1];
    if (last?.day === o.dayMs) last.items.push(o);
    else groups.push({ day: o.dayMs, items: [o] });
  }
  return groups;
}
