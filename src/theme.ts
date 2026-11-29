import { themes } from "../shared/widgets";
import type { Theme } from "./api";

const KEY = "home.theme";

/** Theme auf die Seite anwenden und lokal merken, damit schon die Anmeldeseite im gewählten Theme erscheint. */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // privater Modus o. ä. – dann eben ohne Merken
  }
}

export function applyStoredTheme() {
  let theme: string | null = null;
  try {
    theme = localStorage.getItem(KEY);
  } catch {
    theme = null;
  }
  document.documentElement.dataset.theme = (themes as readonly string[]).includes(theme ?? "")
    ? theme!
    : "dark";
}

export const backgroundUrl = (version: number) => `/api/settings/background?v=${version}`;
