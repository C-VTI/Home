import { useEffect, useState } from "react";
import { type SearchEngine, searchEngines } from "../shared/widgets";
import { api, errorMessage, type User } from "./api";

/**
 * Suchfeld in der Kopfzeile mit der in den Einstellungen gewählten Suchmaschine (F-SRCH-01).
 * Taste "/" springt hierher (F-SRCH-02).
 */
export function HeaderSearch({ engine: id }: { engine: SearchEngine }) {
  const engine = searchEngines[id];
  const [query, setQuery] = useState("");
  useSearchShortcut();

  return (
    <form
      className="search header-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (query.trim()) location.href = engine.url + encodeURIComponent(query.trim());
      }}
    >
      <input
        data-search
        type="search"
        value={query}
        placeholder={`Search with ${engine.name}   ( / )`}
        aria-label={`Search with ${engine.name}`}
        onChange={(e) => setQuery(e.target.value)}
      />
    </form>
  );
}

/** Einstellung: Suche an/aus und Suchmaschine (F-SRCH-01). */
export function SearchSettings({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const [error, setError] = useState<string | null>(null);

  async function choose(searchEngine: SearchEngine | null) {
    setError(null);
    const previous = user;
    onChange({ ...user, searchEngine }); // sofort anzeigen
    try {
      const r = await api<{ user: User }>("/settings", { searchEngine }, "PATCH");
      onChange(r.user);
    } catch (err) {
      onChange(previous);
      setError(errorMessage(err));
    }
  }

  return (
    <section className="settings-group">
      <h2>Search</h2>
      <label>
        Search bar in the header
        <select
          value={user.searchEngine ?? ""}
          onChange={(e) => choose((e.target.value || null) as SearchEngine | null)}
        >
          <option value="">Off</option>
          {Object.entries(searchEngines).map(([key, engine]) => (
            <option key={key} value={key}>
              {engine.name}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function useSearchShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== "/" || target.closest("input, textarea, select, [contenteditable]")) return;
      const input = document.querySelector<HTMLInputElement>("input[data-search]");
      if (input) {
        e.preventDefault();
        input.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
