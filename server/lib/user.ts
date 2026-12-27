import { eq } from "drizzle-orm";
import { backgrounds } from "../db/schema";
import type { Db, User } from "../env";

/** Was das Frontend über den angemeldeten Benutzer erfährt. background = Version des Bildes (für Cache) oder null. */
export async function userPayload(db: Db, user: User) {
  const bg = await db
    .select({ updatedAt: backgrounds.updatedAt })
    .from(backgrounds)
    .where(eq(backgrounds.userId, user.id))
    .get();
  return {
    id: user.id,
    email: user.email,
    theme: user.theme,
    searchEngine: user.searchEngine,
    backgroundMode: user.backgroundMode,
    background: bg ? bg.updatedAt.getTime() : null,
  };
}
