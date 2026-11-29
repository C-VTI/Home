import { zValidator } from "@hono/zod-validator";
import type { z } from "zod";

/** Validiert JSON bzw. Query-Parameter; Fehler einheitlich als { error: "invalid_input" }. */
export const json = <T extends z.ZodType>(schema: T) =>
  zValidator("json", schema, (result, c) => {
    if (!result.success) return c.json({ error: "invalid_input" }, 400);
  });

export const query = <T extends z.ZodType>(schema: T) =>
  zValidator("query", schema, (result, c) => {
    if (!result.success) return c.json({ error: "invalid_input" }, 400);
  });
