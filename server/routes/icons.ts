import { Hono } from "hono";
import { z } from "zod";
import { type IconSet, iconSets } from "../../shared/widgets";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { query } from "../lib/validate";

/**
 * Icon-Bibliothek für Bookmarks (F-BM-05, E-06):
 * - dashboard: Logos von Geräten und Apps (homarr-labs/dashboard-icons, Apache-2.0)
 * - lucide: allgemeine Symbole, einfarbig (Lucide, ISC)
 * Icons und Namenslisten werden über die eigene API geladen und im Cloudflare-Cache gehalten.
 */
const sources: Record<IconSet, { list: string; icon: (name: string) => string }> = {
  dashboard: {
    list: "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/tree.json",
    icon: (name) => `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${name}.svg`,
  },
  lucide: {
    list: "https://cdn.jsdelivr.net/npm/lucide-static@1/tags.json",
    icon: (name) => `https://cdn.jsdelivr.net/npm/lucide-static@1/icons/${name}.svg`,
  },
};

const DAY = 24 * 60 * 60;
const MAX_RESULTS = 48;

type Entry = { set: IconSet; name: string; tags: string[] };
let index: Promise<Entry[]> | null = null;

export const iconRoutes = new Hono<AppEnv>()
  .use(requireUser)

  /** Suche nach Name (und bei Lucide nach Stichworten), beste Treffer zuerst. */
  .get("/search", query(z.object({ q: z.string().trim().min(1).max(50) })), async (c) => {
    const q = c.req.valid("query").q.toLowerCase().replace(/\s+/g, "-");
    index ??= loadIndex().catch((err) => {
      index = null; // beim nächsten Mal neu versuchen
      throw err;
    });
    const scored = (await index)
      .map((e) => ({ e, score: score(e, q) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.e.name.length - b.e.name.length)
      .slice(0, MAX_RESULTS);
    return c.json({ icons: scored.map(({ e }) => `${e.set}:${e.name}`) });
  })

  /** Ein einzelnes Icon als SVG. */
  .get("/:set/:name", async (c) => {
    const set = c.req.param("set");
    const name = c.req.param("name");
    if (!(iconSets as readonly string[]).includes(set) || !/^[a-z0-9-]{1,80}$/.test(name))
      return c.json({ error: "not_found" }, 404);

    const res = await cached(sources[set as IconSet].icon(name), 30 * DAY);
    if (!res.ok) return c.json({ error: "not_found" }, 404);
    return new Response(res.body, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": `public, max-age=${30 * DAY}`,
        // Fremde SVGs dürfen auf unserer Domain nie Skripte ausführen.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

/** Treffer-Qualität: exakter Name > Name beginnt mit > Name enthält > Stichwort passt. */
function score(e: Entry, q: string) {
  if (e.name === q) return 100;
  if (e.name.startsWith(q)) return 60;
  if (e.name.includes(q)) return 40;
  const word = q.replace(/-/g, " ");
  if (e.tags.some((t) => t === word)) return 30;
  if (e.tags.some((t) => t.startsWith(word))) return 20;
  return 0;
}

async function loadIndex(): Promise<Entry[]> {
  const [dashboard, lucide] = await Promise.all([
    cached(sources.dashboard.list, DAY).then((r) => r.json() as Promise<{ svg: string[] }>),
    cached(sources.lucide.list, DAY).then((r) => r.json() as Promise<Record<string, string[]>>),
  ]);
  return [
    ...dashboard.svg.map((file) => ({
      set: "dashboard" as const,
      name: file.replace(/\.svg$/, ""),
      tags: [],
    })),
    ...Object.entries(lucide).map(([name, tags]) => ({ set: "lucide" as const, name, tags })),
  ];
}

/** Holt eine URL über den Cloudflare-Cache. */
async function cached(url: string, ttl: number) {
  const cache = caches.default;
  const hit = await cache.match(url);
  if (hit) return hit;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return res;
  const copy = new Response(res.body, res);
  copy.headers.set("Cache-Control", `public, max-age=${ttl}`);
  await cache.put(url, copy.clone());
  return copy;
}
