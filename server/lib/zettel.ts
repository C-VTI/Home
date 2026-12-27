import { and, eq, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { zettelConnections } from "../db/schema";
import type { Db, Env } from "../env";
import { callTool, McpUnauthorized } from "./mcp";
import { open, seal } from "./secretBox";

/**
 * Verbindung zu Zettel: OAuth (PKCE, dynamische Registrierung) und Aufrufe des MCP-Servers (E-10).
 * Tokens verlassen den Server nie und liegen verschlüsselt in D1.
 */

const ORIGIN = "https://mcp.zettel-app.com";
const MCP_URL = `${ORIGIN}/mcp`;
const TIMEOUT_MS = 10_000;
/** Etwas vor Ablauf erneuern, damit das Token während der Anfrage gültig bleibt. */
const RENEW_BEFORE_MS = 60_000;
/** Länger als TIMEOUT_MS: Die Sperre darf nicht ablaufen, solange eine Erneuerung läuft. */
const LOCK_MS = 15_000;

/** Nicht (mehr) mit Zettel verbunden: Der Benutzer muss sich neu anmelden. */
export class ZettelDisconnected extends Error {}

type Connection = typeof zettelConnections.$inferSelect;

const tokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive().optional(),
});
type Tokens = z.infer<typeof tokenResponse>;

const redirectUri = (env: Env) => `${env.APP_URL}/api/zettel/callback`;
const expiry = (tokens: Tokens) => new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000);

// ── Anmeldung ────────────────────────────────────────────────

/** Meldet Home bei Zettel als App an und liefert deren Client-ID. */
export async function registerClient(env: Env) {
  const res = await fetch(`${ORIGIN}/oauth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Home",
      redirect_uris: [redirectUri(env)],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "zettel",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Zettel register: HTTP ${res.status}`);
  return z.object({ client_id: z.string().min(1) }).parse(await res.json()).client_id;
}

export async function authorizeUrl(env: Env, login: { clientId: string; state: string; verifier: string }) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(login.verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${ORIGIN}/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: login.clientId,
    redirect_uri: redirectUri(env),
    scope: "zettel",
    state: login.state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: MCP_URL,
  })}`;
}

/** Löst den Code aus dem Callback ein und speichert die Verbindung. */
export async function connect(
  db: Db,
  env: Env,
  userId: string,
  login: { clientId: string; code: string; verifier: string },
) {
  const res = await tokenRequest({
    grant_type: "authorization_code",
    client_id: login.clientId,
    code: login.code,
    code_verifier: login.verifier,
    redirect_uri: redirectUri(env),
  });
  if (!res.ok) throw new Error(`Zettel token: HTTP ${res.status}`);
  const tokens = tokenResponse.parse(await res.json());
  const values = {
    clientId: login.clientId,
    accessToken: await seal(env.TOKEN_KEY!, userId, tokens.access_token),
    refreshToken: tokens.refresh_token ? await seal(env.TOKEN_KEY!, userId, tokens.refresh_token) : null,
    expiresAt: expiry(tokens),
    lockedUntil: null,
  };
  await db
    .insert(zettelConnections)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: zettelConnections.userId, set: values });
}

/** Löscht die Verbindung und widerruft sie bei Zettel (soweit erreichbar). */
export async function disconnect(db: Db, env: Env, userId: string) {
  const [row] = await db.delete(zettelConnections).where(eq(zettelConnections.userId, userId)).returning();
  if (!row) return;
  try {
    const token = await open(env.TOKEN_KEY!, userId, row.refreshToken ?? row.accessToken);
    const res = await fetch(`${ORIGIN}/oauth/revoke`, {
      method: "POST",
      body: new URLSearchParams({ token, client_id: row.clientId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.warn(`Zettel revoke: ${err}`);
  }
}

const tokenRequest = (params: Record<string, string>) =>
  fetch(`${ORIGIN}/oauth/token`, {
    method: "POST",
    body: new URLSearchParams({ ...params, resource: MCP_URL }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

// ── Aufrufe ──────────────────────────────────────────────────

/** Ruft ein Tool von Zettel auf; ein abgelehntes Token wird einmal erneuert. */
export async function callZettel(db: Db, env: Env, userId: string, tool: string, args: object = {}) {
  const token = await accessToken(db, env, userId);
  try {
    return await callTool(MCP_URL, token, tool, args);
  } catch (err) {
    if (!(err instanceof McpUnauthorized)) throw err;
    return callTool(MCP_URL, await accessToken(db, env, userId, token), tool, args);
  }
}

/** Gültiges Access-Token. rejected: ein Token, das Zettel trotz Laufzeit abgelehnt hat. */
async function accessToken(db: Db, env: Env, userId: string, rejected?: string): Promise<string> {
  if (!env.TOKEN_KEY) throw new Error("TOKEN_KEY is not set");
  const key = env.TOKEN_KEY;

  /** Das gespeicherte Token, falls es noch brauchbar ist. */
  const usable = async (row: Connection) => {
    if (row.expiresAt.getTime() - RENEW_BEFORE_MS < Date.now()) return null;
    const token = await open(key, userId, row.accessToken);
    return token === rejected ? null : token;
  };

  // Refresh-Tokens gelten oft nur einmal. Laden mehrere Widgets oder Geräte gleichzeitig, erneuert
  // deshalb nur die Anfrage mit der Sperre; die anderen warten auf deren Ergebnis.
  const giveUpAt = Date.now() + LOCK_MS;
  while (Date.now() < giveUpAt) {
    const row = await db.select().from(zettelConnections).where(eq(zettelConnections.userId, userId)).get();
    if (!row) throw new ZettelDisconnected();
    const token = await usable(row);
    if (token) return token;

    const now = new Date();
    const [locked] = await db
      .update(zettelConnections)
      .set({ lockedUntil: new Date(now.getTime() + LOCK_MS) })
      .where(
        and(
          eq(zettelConnections.userId, userId),
          // Nur, wenn inzwischen niemand erneuert hat
          eq(zettelConnections.accessToken, row.accessToken),
          or(isNull(zettelConnections.lockedUntil), lt(zettelConnections.lockedUntil, now)),
        ),
      )
      .returning();
    if (locked) return refresh(db, key, locked);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("Zettel: timed out waiting for token refresh");
}

/** Erneuert die Tokens. Der Aufrufer hält die Sperre. */
async function refresh(db: Db, key: string, row: Connection) {
  // Verbindet sich der Benutzer währenddessen neu, bleiben die neuen Tokens unberührt.
  const unchanged = and(eq(zettelConnections.userId, row.userId), eq(zettelConnections.accessToken, row.accessToken));
  const drop = async () => {
    await db.delete(zettelConnections).where(unchanged);
    return new ZettelDisconnected();
  };
  if (!row.refreshToken) throw await drop();

  try {
    const res = await tokenRequest({
      grant_type: "refresh_token",
      client_id: row.clientId,
      refresh_token: await open(key, row.userId, row.refreshToken),
    });
    if (!res.ok) {
      const { error } = (await res.json().catch(() => ({}))) as { error?: string };
      if (error === "invalid_grant" || error === "invalid_client") throw await drop();
      throw new Error(`Zettel refresh: HTTP ${res.status}`);
    }
    const tokens = tokenResponse.parse(await res.json());
    await db
      .update(zettelConnections)
      .set({
        accessToken: await seal(key, row.userId, tokens.access_token),
        // Ohne neues Refresh-Token gilt das bisherige weiter
        ...(tokens.refresh_token ? { refreshToken: await seal(key, row.userId, tokens.refresh_token) } : {}),
        expiresAt: expiry(tokens),
        lockedUntil: null,
      })
      .where(unchanged);
    return tokens.access_token;
  } catch (err) {
    if (!(err instanceof ZettelDisconnected))
      await db.update(zettelConnections).set({ lockedUntil: null }).where(unchanged);
    throw err;
  }
}
