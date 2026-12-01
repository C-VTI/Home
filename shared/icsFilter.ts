/** Textfilter für ICS-Dateien, ohne ical.js – läuft auch im Worker. */

/**
 * Entfernt vergangene Einzeltermine und beendete Serien schon im Text, ohne zu parsen (~1 ms).
 * Exchange-/Outlook-Kalender enthalten oft Tausende alte Termine; so bleibt die Datei im Cache
 * und für den Browser klein. Im Zweifel bleibt ein Termin drin.
 */
export function dropPastEvents(ics: string, cutoffMs: number) {
  const cutoff = new Date(cutoffMs).toISOString().slice(0, 10).replace(/-/g, "");
  return ics
    // Outlook lässt Zeitzonen-Regeln 1601 beginnen; ical.js rechnet jeden Wechsel seither einzeln
    // aus (bis 15 ms). Ab 1970 reicht für alle Termine, die hier angezeigt werden.
    .replace(/^(DTSTART:)1[0-8]\d\d(\d{4}T)/gm, "$11970$2")
    .replace(/BEGIN:VEVENT\r?\n[\s\S]*?END:VEVENT(\r?\n)?/g, (block) => {
      if (/^(RRULE|RDATE)/m.test(block)) {
        const until = /^RRULE:.*UNTIL=(\d{8})/m.exec(block)?.[1];
        return until && until < cutoff && !/^RDATE/m.test(block) ? "" : block;
      }
      if (/^DURATION/m.test(block)) return block;
      // Ausnahme einer Serie: nur weg, wenn auch der ursprüngliche Termin vorbei ist – sonst
      // tauchte ein in die Vergangenheit verschobener Termin am alten Datum wieder auf.
      const original = /^RECURRENCE-ID[^:\r\n]*:(\d{8})/m.exec(block)?.[1];
      if (original && original >= cutoff) return block;
      const end = (/^DTEND[^:\r\n]*:(\d{8})/m.exec(block) ?? /^DTSTART[^:\r\n]*:(\d{8})/m.exec(block))?.[1];
      return end && end < cutoff ? "" : block;
    });
}
