import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "../env";

/** Führt mehrere Abfragen in einem D1-Batch aus; eine leere Liste ist erlaubt (db.batch nicht). */
export async function runBatch(db: Db, queries: BatchItem<"sqlite">[]) {
  if (queries.length) await db.batch(queries as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
}
