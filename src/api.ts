import type { BackgroundMode, SearchEngine, Theme } from "../shared/widgets";

export type { SearchEngine, Theme };

export type User = {
  id: string;
  email: string;
  theme: Theme;
  /** Suchmaschine der Kopfzeile oder null = keine Suche */
  searchEngine: SearchEngine | null;
  backgroundMode: BackgroundMode;
  /** Version des eigenen Hintergrundbilds (Zeitstempel) oder null = keins; auch gesetzt, wenn Videos gewählt sind */
  background: number | null;
};

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

/** Ruft die eigene API auf (/api/...). Wirft ApiError mit dem Fehlercode des Servers. */
export async function api<T = void>(
  path: string,
  body?: unknown,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" = body === undefined ? "GET" : "POST",
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error ?? "server_error", res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const messages: Record<string, string> = {
  invalid_input: "Please check your input. Passwords need at least 8 characters.",
  invalid_credentials: "Wrong email or password.",
  invalid_token: "This link is invalid or has expired. Please request a new one.",
  rate_limited: "Too many attempts. Please wait a while and try again.",
  too_large: "The image is too large.",
  last_page: "You need at least one page.",
  zettel_unavailable: "Zettel is not reachable right now. Please try again later.",
  zettel_disconnected: "Zettel is not connected. Connect it in Settings.",
  unauthorized: "Please sign in again.",
};

export const errorMessage = (err: unknown) =>
  (err instanceof ApiError && messages[err.code]) || "Something went wrong. Please try again.";
