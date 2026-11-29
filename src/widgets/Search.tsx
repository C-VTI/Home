import { useState } from "react";
import { searchEngines, type WidgetOf } from "../../shared/widgets";

/** Suchfeld mit der im Widget eingestellten Suchmaschine (F-SRCH-01). Taste "/" springt hierher. */
export function SearchWidget({ widget }: { widget: WidgetOf<"search"> }) {
  const engine = searchEngines[widget.config.engine];
  const [query, setQuery] = useState("");

  return (
    <form
      className="search"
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
