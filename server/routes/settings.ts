import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { backgroundModes, searchEngineIds, themes } from "../../shared/widgets";
import { backgrounds, users } from "../db/schema";
import type { AppEnv } from "../env";
import { requireUser } from "../lib/session";
import { userPayload } from "../lib/user";
import { json } from "../lib/validate";

/** Das Frontend verkleinert Bilder vorher; die Grenze schützt die Datenbank (max. 2 MB pro Zeile). */
export const MAX_BYTES = 1_000_000;
export const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export const settingsRoutes = new Hono<AppEnv>()
  .use(requireUser)

  /** Theme (F-UI-01), Suchmaschine der Kopfzeile (F-SRCH-01, null = keine Suche) und Art des Hintergrunds (F-UI-02) ändern. */
  .patch(
    "/",
    json(
      z
        .object({
          theme: z.enum(themes),
          searchEngine: z.enum(searchEngineIds).nullable(),
          backgroundMode: z.enum(backgroundModes),
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0),
    ),
    async (c) => {
      const [user] = await c.var.db
        .update(users)
        .set(c.req.valid("json"))
        .where(eq(users.id, c.var.user.id))
        .returning();
      return c.json({ user: await userPayload(c.var.db, user!) });
    },
  )

  /** Hintergrundbild hochladen (F-UI-02). Body = das Bild selbst. */
  .put("/background", async (c) => {
    const type = c.req.header("Content-Type") ?? "";
    if (!imageTypes.includes(type)) return c.json({ error: "invalid_input" }, 400);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES)
      return c.json({ error: "too_large" }, 413);

    const updatedAt = new Date();
    const row = { contentType: type, data: toBase64(bytes), updatedAt };
    await c.var.db
      .insert(backgrounds)
      .values({ userId: c.var.user.id, ...row })
      .onConflictDoUpdate({ target: backgrounds.userId, set: row });
    return c.json({ background: updatedAt.getTime() });
  })

  .delete("/background", async (c) => {
    await c.var.db.delete(backgrounds).where(eq(backgrounds.userId, c.var.user.id));
    return c.body(null, 204);
  })

  /**
   * Bild ausliefern. Die URL enthält die Version (?v=…), daher darf der Browser es dauerhaft
   * zwischenspeichern; ein neues Bild bekommt eine neue URL.
   */
  .get("/background", async (c) => {
    const bg = await c.var.db
      .select()
      .from(backgrounds)
      .where(eq(backgrounds.userId, c.var.user.id))
      .get();
    if (!bg) return c.json({ error: "not_found" }, 404);
    return new Response(fromBase64(bg.data), {
      headers: {
        "Content-Type": bg.contentType,
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  });

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromBase64(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
