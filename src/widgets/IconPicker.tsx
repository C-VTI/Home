import { useEffect, useState } from "react";
import { api } from "../api";

/**
 * Icon aus der Bibliothek (F-BM-05). "dashboard:…" = farbiges Logo,
 * "lucide:…" = einfarbiges Symbol in der Schriftfarbe (passt so zu jedem Theme).
 */
export function LibraryIcon({ id }: { id: string }) {
  const [set, name] = id.split(":");
  const src = `/api/icons/${set}/${name}`;
  if (set === "lucide")
    return <span className="favicon symbol" style={{ maskImage: `url(${src})`, WebkitMaskImage: `url(${src})` }} />;
  return <img className="favicon" src={src} alt="" loading="lazy" />;
}

/** Suche in beiden Sammlungen; Klick wählt das Icon. */
export function IconPicker(props: { selected: string | null; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [icons, setIcons] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setIcons(null);
      return;
    }
    // kurz warten, bis fertig getippt ist
    const timer = setTimeout(() => {
      api<{ icons: string[] }>(`/icons/search?q=${encodeURIComponent(q)}`)
        .then((r) => {
          setIcons(r.icons);
          setFailed(false);
        })
        .catch(() => setFailed(true));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="icon-picker">
      <input
        type="search"
        autoFocus
        value={query}
        placeholder="Search icons, e.g. router, nas, synology, plex"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      {failed && <p className="error">Icons could not be loaded.</p>}
      {icons && icons.length === 0 && <p className="hint">No icons found.</p>}
      {icons && icons.length > 0 && (
        <div className="icon-grid">
          {icons.map((id) => (
            <button
              type="button"
              key={id}
              title={id.split(":")[1]}
              className={id === props.selected ? "selected" : ""}
              onClick={() => props.onSelect(id)}
            >
              <LibraryIcon id={id} />
            </button>
          ))}
        </div>
      )}
      <p className="hint">Logos: Dashboard Icons · Symbols: Lucide</p>
    </div>
  );
}
