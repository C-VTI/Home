import { eq } from "drizzle-orm";
import { rateLimits } from "../db/schema";
import type { Db } from "../env";

/**
 * Einfaches Rate-Limiting mit festem Zeitfenster (NF-04).
 * Gibt false zurück, wenn für diesen Schlüssel im Fenster schon `limit` Versuche gezählt wurden.
 */
export async function allow(db: Db, key: string, limit: number, windowSeconds: number) {
  const now = new Date();
  const row = await db.select().from(rateLimits).where(eq(rateLimits.key, key)).get();

  if (!row || row.windowStart.getTime() + windowSeconds * 1000 < now.getTime()) {
    await db
      .insert(rateLimits)
      .values({ key, windowStart: now, count: 1 })
      .onConflictDoUpdate({ target: rateLimits.key, set: { windowStart: now, count: 1 } });
    return true;
  }
  if (row.count >= limit) return false;

  await db
    .update(rateLimits)
    .set({ count: row.count + 1 })
    .where(eq(rateLimits.key, key));
  return true;
}
