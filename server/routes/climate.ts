import { and, asc, desc, eq, gte, max, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  type ClimateData,
  climateHours,
  type ClimatePoint,
  READING_INTERVAL_S,
  type Sensor,
} from "../../shared/climate";
import { climateReadings, sensors } from "../db/schema";
import type { AppEnv, Db } from "../env";
import { randomToken, sha256 } from "../lib/crypto";
import { requireUser } from "../lib/session";
import { json, query } from "../lib/validate";

/** Messungen, die so kurz nach der letzten eintreffen, werden abgelehnt (z. B. ein Programm in einer Schleife). */
const MIN_GAP_S = 60;

/** Zeitraum des Verlaufs: 6, 24 oder 168 Stunden. */
const hoursParam = z.coerce.number().refine((h) => (climateHours as readonly number[]).includes(h));

const sensorName = z.object({ name: z.string().trim().min(1).max(40) });

/** Was eine Oxocard schickt; jeder Wert ist optional, aber mindestens einer muss da sein. */
const readingInput = z
  .object({
    co2: z.number().min(0).max(40_000).nullable().optional(),
    temperature: z.number().min(-40).max(85).nullable().optional(),
    humidity: z.number().min(0).max(100).nullable().optional(),
  })
  .refine((r) => r.co2 != null || r.temperature != null || r.humidity != null);

/** Geräteschlüssel: "hk_" + 256 Bit. Das Präfix macht ihn in Programmen und Logs erkennbar. */
const newKey = () => `hk_${randomToken()}`;

const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

async function ownedSensor(db: Db, userId: string, id: string) {
  return db
    .select()
    .from(sensors)
    .where(and(eq(sensors.id, id), eq(sensors.userId, userId)))
    .get();
}

async function listSensors(db: Db, userId: string): Promise<Sensor[]> {
  const rows = await db
    .select({ id: sensors.id, name: sensors.name, last: max(climateReadings.measuredAt) })
    .from(sensors)
    .leftJoin(climateReadings, eq(climateReadings.sensorId, sensors.id))
    .where(eq(sensors.userId, userId))
    .groupBy(sensors.id)
    .orderBy(asc(sensors.createdAt));
  return rows.map((r) => ({ id: r.id, name: r.name, lastReadingAt: r.last ? toSeconds(r.last) : null }));
}

/** max() über eine Timestamp-Spalte kommt je nach Weg als Date oder als Zahl (Sekunden) zurück. */
const toSeconds = (value: Date | number) => (value instanceof Date ? Math.floor(value.getTime() / 1000) : value);

/** Sensoren verwalten (F-CLIM-01): nur angemeldet. */
export const sensorRoutes = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => c.json({ sensors: await listSensors(c.var.db, c.var.user.id) }))

  /** Neuer Sensor. Der Schlüssel steht nur in dieser Antwort; gespeichert wird sein Hash. */
  .post("/", json(sensorName), async (c) => {
    const key = newKey();
    const [row] = await c.var.db
      .insert(sensors)
      .values({
        id: crypto.randomUUID(),
        userId: c.var.user.id,
        name: c.req.valid("json").name,
        keyHash: await sha256(key),
      })
      .returning();
    const sensor: Sensor = { id: row!.id, name: row!.name, lastReadingAt: null };
    return c.json({ sensor, key }, 201);
  })

  .patch("/:id", json(sensorName), async (c) => {
    const sensor = await ownedSensor(c.var.db, c.var.user.id, c.req.param("id"));
    if (!sensor) return c.json({ error: "not_found" }, 404);
    await c.var.db.update(sensors).set(c.req.valid("json")).where(eq(sensors.id, sensor.id));
    return c.body(null, 204);
  })

  /** Neuer Schlüssel; der alte gilt sofort nicht mehr. */
  .post("/:id/key", async (c) => {
    const sensor = await ownedSensor(c.var.db, c.var.user.id, c.req.param("id"));
    if (!sensor) return c.json({ error: "not_found" }, 404);
    const key = newKey();
    await c.var.db
      .update(sensors)
      .set({ keyHash: await sha256(key) })
      .where(eq(sensors.id, sensor.id));
    return c.json({ key });
  })

  /** Löscht den Sensor mit allen Messungen. */
  .delete("/:id", async (c) => {
    const sensor = await ownedSensor(c.var.db, c.var.user.id, c.req.param("id"));
    if (!sensor) return c.json({ error: "not_found" }, 404);
    await c.var.db.delete(sensors).where(eq(sensors.id, sensor.id));
    return c.body(null, 204);
  });

export const climateRoutes = new Hono<AppEnv>()
  /**
   * Messung eines Sensors (F-CLIM-02). Anmeldung mit "Authorization: Bearer <Schlüssel>".
   * Antwortet mit 200, weil postRequest() auf der Oxocard nur dann true liefert.
   */
  .post("/readings", async (c) => {
    const key = c.req.header("Authorization")?.match(/^Bearer\s+(\S+)$/)?.[1];
    if (!key) return c.json({ error: "unauthorized" }, 401);
    const sensor = await c.var.db
      .select({ id: sensors.id })
      .from(sensors)
      .where(eq(sensors.keyHash, await sha256(key)))
      .get();
    if (!sensor) return c.json({ error: "unauthorized" }, 401);

    // Den Body selbst lesen: nicht jedes Gerät setzt Content-Type: application/json.
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch {
      return c.json({ error: "invalid_input" }, 400);
    }
    const input = readingInput.safeParse(body);
    if (!input.success) return c.json({ error: "invalid_input" }, 400);

    const now = Math.floor(Date.now() / 1000);
    const last = await c.var.db
      .select({ at: climateReadings.measuredAt })
      .from(climateReadings)
      .where(eq(climateReadings.sensorId, sensor.id))
      .orderBy(desc(climateReadings.measuredAt))
      .limit(1)
      .get();
    if (last && now - toSeconds(last.at) < MIN_GAP_S) return c.json({ error: "rate_limited" }, 429);

    const { co2, temperature, humidity } = input.data;
    await c.var.db.insert(climateReadings).values({
      sensorId: sensor.id,
      measuredAt: new Date(now * 1000),
      co2: co2 == null ? null : Math.round(co2),
      temperature: round1(temperature ?? null),
      humidity: round1(humidity ?? null),
    });
    return c.json({ ok: true });
  })

  /**
   * Verlauf eines Sensors (F-CLIM-03): ?sensor=<id>&hours=6|24|168. Bis 24 h die einzelnen
   * Messungen, darüber Stundenmittel – gerechnet in SQLite, nicht im Worker (CPU-Limit, O-02).
   */
  .get("/", requireUser, query(z.object({ sensor: z.string(), hours: hoursParam })), async (c) => {
    const { sensor: sensorId, hours } = c.req.valid("query");
    const sensor = await ownedSensor(c.var.db, c.var.user.id, sensorId);
    if (!sensor) return c.json({ error: "not_found" }, 404);
    return c.json(await climateData(c.var.db, sensor, hours));
  })

  /**
   * Derselbe Verlauf ohne Anmeldung (F-CLIM-04), z. B. für den Familienkalender auf dem
   * E-Ink-Display: /api/climate/public/<sensor-id>?hours=24. Die Sensor-ID ist der Zugang.
   */
  .get("/public/:id", query(z.object({ hours: hoursParam })), async (c) => {
    const sensor = await c.var.db.select().from(sensors).where(eq(sensors.id, c.req.param("id"))).get();
    if (!sensor) return c.json({ error: "not_found" }, 404);
    return c.json(await climateData(c.var.db, sensor, c.req.valid("query").hours));
  });

async function climateData(
  db: Db,
  sensor: { id: string; name: string },
  hours: number,
): Promise<ClimateData> {
  const since = new Date(Date.now() - hours * 3600 * 1000);
  const inRange = and(eq(climateReadings.sensorId, sensor.id), gte(climateReadings.measuredAt, since));
  const hourly = hours > 24;
  const step = hourly ? 3600 : READING_INTERVAL_S;

  const [latest, points] = await Promise.all([
    db
      .select()
      .from(climateReadings)
      .where(eq(climateReadings.sensorId, sensor.id))
      .orderBy(desc(climateReadings.measuredAt))
      .limit(1)
      .get(),
    hourly
      ? db
          .select({
            t: sql<number>`(${climateReadings.measuredAt} / 3600) * 3600`,
            co2: sql<number | null>`round(avg(${climateReadings.co2}))`,
            temperature: sql<number | null>`round(avg(${climateReadings.temperature}), 1)`,
            humidity: sql<number | null>`round(avg(${climateReadings.humidity}), 1)`,
          })
          .from(climateReadings)
          .where(inRange)
          .groupBy(sql`${climateReadings.measuredAt} / 3600`)
          .orderBy(sql`1`)
      : db
          .select()
          .from(climateReadings)
          .where(inRange)
          .orderBy(asc(climateReadings.measuredAt))
          .then((rows) => rows.map(toPoint)),
  ]);

  return {
    sensor: { id: sensor.id, name: sensor.name },
    latest: latest ? toPoint(latest) : null,
    points,
    step,
  };
}

function toPoint(row: typeof climateReadings.$inferSelect): ClimatePoint {
  return {
    t: toSeconds(row.measuredAt),
    co2: row.co2,
    temperature: row.temperature,
    humidity: row.humidity,
  };
}
