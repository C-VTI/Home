import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { dropPastEvents } from "../../shared/icsFilter";
import { feedCache } from "../db/schema";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { query } from "../lib/validate";

/** Kalender werden höchstens alle 15 Minuten neu geladen, wie die News-Feeds. */
const MAX_AGE_MS = 15 * 60 * 1000;
/** D1 erlaubt höchstens 2 MB pro Zeile; grössere Kalender werden nicht zwischengespeichert. */
const MAX_CACHE_CHARS = 1_500_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Liefert die ICS-Datei eines Kalenders ohne vergangene Termine. Ausgewertet wird sie im
 * Browser (shared/ics.ts) – das wäre für den Worker zu viel CPU (Gratis-Plan: 10 ms).
 */
export const calendarRoutes = new Hono<AppEnv>().use(requireUser).get(
  "/",
  query(z.object({ url: z.url({ protocol: /^(https?|webcal)$/ }).max(2000) })),
  async (c) => {
    const httpUrl = c.req.valid("query").url.replace(/^webcal:/i, "https:");
    const key = `ics:${httpUrl}`;
    const cached = await c.var.db.select().from(feedCache).where(eq(feedCache.url, key)).get();
    if (cached && Date.now() - cached.fetchedAt.getTime() < MAX_AGE_MS)
      return c.json({ ics: cached.items as string });

    try {
      const res = await fetch(httpUrl, {
        headers: { Accept: "text/calendar, */*;q=0.5" },
        // Outlook braucht für grosse Kalender gut 4 Sekunden.
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.includes("BEGIN:VCALENDAR")) throw new Error("not an iCalendar file");
      const ics = dropPastEvents(text, Date.now() - 2 * DAY_MS);
      if (ics.length <= MAX_CACHE_CHARS)
        await c.var.db
          .insert(feedCache)
          .values({ url: key, fetchedAt: new Date(), items: ics })
          .onConflictDoUpdate({ target: feedCache.url, set: { fetchedAt: new Date(), items: ics } });
      return c.json({ ics });
    } catch (err) {
      console.warn(`Calendar ${httpUrl}: ${err}`);
      // Lieber veraltete Termine zeigen als gar keine; das Widget blendet vergangene aus.
      if (cached) return c.json({ ics: cached.items as string });
      return c.json({ error: "calendar_unavailable" }, 502);
    }
  },
);
