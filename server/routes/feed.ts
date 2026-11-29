import { eq } from "drizzle-orm";
import { XMLParser } from "fast-xml-parser";
import { Hono } from "hono";
import { z } from "zod";
import type { FeedItem } from "../../shared/widgets";
import { feedCache } from "../db/schema";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { query } from "../lib/validate";

/** Feeds werden höchstens alle 15 Minuten neu geladen (F-NEWS-01). */
const MAX_AGE_MS = 15 * 60 * 1000;
const MAX_ITEMS = 50;

export const feedRoutes = new Hono<AppEnv>().use(requireUser).get(
  "/",
  query(z.object({ url: z.url({ protocol: /^https?$/ }).max(2000) })),
  async (c) => {
    const { url } = c.req.valid("query");
    const cached = await c.var.db.select().from(feedCache).where(eq(feedCache.url, url)).get();
    if (cached && Date.now() - cached.fetchedAt.getTime() < MAX_AGE_MS)
      return c.json({ items: cached.items as FeedItem[] });

    try {
      const res = await fetch(url, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = parseFeed(await res.text());
      await c.var.db
        .insert(feedCache)
        .values({ url, fetchedAt: new Date(), items })
        .onConflictDoUpdate({ target: feedCache.url, set: { fetchedAt: new Date(), items } });
      return c.json({ items });
    } catch (err) {
      console.warn(`Feed ${url}: ${err}`);
      // Lieber veraltete Einträge zeigen als gar keine.
      if (cached) return c.json({ items: cached.items as FeedItem[] });
      return c.json({ error: "feed_unavailable" }, 502);
    }
  },
);

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

type Node = Record<string, unknown> | string | number | undefined;
const list = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const text = (v: Node): string =>
  typeof v === "string" || typeof v === "number" ? String(v) : String(v?.["#text"] ?? "");
const attr = (v: Node, name: string) =>
  typeof v === "object" && v ? (v[`@_${name}`] as string | undefined) : undefined;

/** Liest RSS 2.0 und Atom. Bild aus enclosure/media oder dem ersten <img> der Beschreibung. */
export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const rssItems = list<Record<string, Node>>(doc?.rss?.channel?.item);
  const atomEntries = list<Record<string, Node>>(doc?.feed?.entry);

  const items: FeedItem[] = rssItems.map((it) => {
    const html = text(it.description ?? it["content:encoded"]);
    return {
      title: clean(text(it.title)),
      link: text(it.link),
      date: toIso(text(it.pubDate ?? it["dc:date"])),
      summary: summarize(html),
      image:
        attr(it.enclosure, "url") ??
        attr(it["media:content"], "url") ??
        attr(it["media:thumbnail"], "url") ??
        firstImage(html),
    };
  });

  for (const entry of atomEntries) {
    const links = list(entry.link as Node | Node[]);
    const link = links.find((l) => (attr(l, "rel") ?? "alternate") === "alternate") ?? links[0];
    const html = text(entry.summary ?? entry.content);
    items.push({
      title: clean(text(entry.title)),
      link: attr(link, "href") ?? "",
      date: toIso(text(entry.published ?? entry.updated)),
      summary: summarize(html),
      image: attr(entry["media:thumbnail"], "url") ?? firstImage(html),
    });
  }

  return items.filter((i) => i.title && /^https?:\/\//.test(i.link)).slice(0, MAX_ITEMS);
}

const toIso = (value: string) => {
  const d = new Date(value);
  return value && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};

const firstImage = (html: string) => {
  const src = /<img[^>]+src=["']([^"']+)["']/i.exec(html)?.[1];
  return src && /^https?:\/\//.test(src) ? src : null;
};

const clean = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const summarize = (html: string) => {
  const s = clean(html);
  return s.length > 300 ? `${s.slice(0, 297)}…` : s;
};
