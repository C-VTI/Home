// Einstiegspunkt für Cloudflare Pages Functions: alle Anfragen auf /api/* gehen an die Hono-App.
import { handle } from "hono/cloudflare-pages";
import { app } from "../../server/app";

export const onRequest = handle(app);
