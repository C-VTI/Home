import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { query } from "../lib/validate";

/**
 * Favicon einer Website ermitteln (F-BM-04): zuerst die Icons aus dem <head> der Startseite
 * (apple-touch-icon bevorzugt, weil grösser), sonst /favicon.ico.
 * Ergebnisse werden im Cloudflare-Cache gespeichert (7 Tage, "nicht gefunden" 1 Tag).
 * 404 → das Frontend zeigt den Anfangsbuchstaben.
 */
const FOUND_TTL = 7 * 24 * 60 * 60;
const MISSING_TTL = 24 * 60 * 60;
const MAX_BYTES = 256 * 1024;

export const faviconRoutes = new Hono<AppEnv>().use(requireUser).get(
  "/",
  query(z.object({ domain: z.string().regex(/^[a-z0-9.-]+(:\d{1,5})?$/i).max(253) })),
  async (c) => {
    const domain = c.req.valid("query").domain.toLowerCase();
    const cacheKey = new Request(`https://favicon.cache/${domain}`);
    const cache = caches.default;

    const hit = await cache.match(cacheKey);
    if (hit) return hit;

    const icon = await findIcon(domain).catch(() => null);
    const response = icon
      ? new Response(icon.body, {
          headers: {
            "Content-Type": icon.type,
            "Cache-Control": `public, max-age=${FOUND_TTL}`,
            // Fremde Bilder (auch SVG) dürfen auf unserer Domain nie Skripte ausführen.
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
            "X-Content-Type-Options": "nosniff",
          },
        })
      : new Response(null, { status: 404, headers: { "Cache-Control": `public, max-age=${MISSING_TTL}` } });

    c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
);

async function findIcon(domain: string) {
  const page = await fetch(`https://${domain}/`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; HomeStartpage/1.0)" },
    signal: AbortSignal.timeout(5000),
  });
  const base = page.url || `https://${domain}/`;
  const html = page.ok ? (await page.text()).slice(0, 200_000) : "";

  for (const href of [...iconLinks(html), "/favicon.ico"]) {
    const image = await fetchImage(new URL(href, base).toString());
    if (image) return image;
  }
  return null;
}

/** <link rel="...icon..." href="..."> in sinnvoller Reihenfolge. */
function iconLinks(html: string) {
  const links: { href: string; score: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /rel=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href || !rel.includes("icon") || rel.includes("mask")) continue;
    const size = Number(/sizes=["'](\d+)x\d+["']/i.exec(tag)?.[1] ?? 0);
    const score = (rel.includes("apple-touch-icon") ? 1000 : 0) + Math.min(size, 256);
    links.push({ href: href.replace(/&amp;/g, "&"), score });
  }
  return links.sort((a, b) => b.score - a.score).map((l) => l.href);
}

async function fetchImage(url: string) {
  if (!/^https?:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const type = res.headers.get("Content-Type") ?? "";
    if (!res.ok || !/^image\//.test(type)) return null;
    const body = await res.arrayBuffer();
    return body.byteLength > 0 && body.byteLength <= MAX_BYTES ? { body, type } : null;
  } catch {
    return null;
  }
}
