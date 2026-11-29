import { useEffect, useState } from "react";
import type { FeedItem, WidgetOf } from "../../shared/widgets";
import { api } from "../api";
import { useInterval } from "./useInterval";

const REFRESH_MS = 15 * 60 * 1000;
/** Einträge pro Seite und ob der erste hervorgehoben wird – je nach Grösse (F-NEWS-02). */
const layout = {
  S: { perPage: 5, featured: false },
  M: { perPage: 7, featured: true },
  L: { perPage: 11, featured: true },
};

export function NewsWidget({ widget }: { widget: WidgetOf<"news"> }) {
  const { feedUrl } = widget.config;
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);

  const load = () => {
    api<{ items: FeedItem[] }>(`/feed?url=${encodeURIComponent(feedUrl)}`)
      .then((r) => {
        setItems(r.items);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    setPage(0);
    load();
  }, [feedUrl]);
  useInterval(load, REFRESH_MS);

  if (failed && !items) return <p className="hint">This feed could not be loaded.</p>;
  if (!items) return <p className="hint">Loading…</p>;
  if (items.length === 0) return <p className="hint">The feed is empty.</p>;

  const { perPage, featured } = layout[widget.size ?? "M"];
  const pages = Math.ceil(items.length / perPage);
  const current = Math.min(page, pages - 1);
  const visible = items.slice(current * perPage, (current + 1) * perPage);
  const [first, ...rest] = visible;
  const showFeatured = featured && first;

  return (
    <div className="news">
      {showFeatured && (
        <a className="news-featured" href={first.link} target="_blank" rel="noopener noreferrer">
          {first.image && <img src={first.image} alt="" loading="lazy" />}
          <div>
            <strong>{first.title}</strong>
            <span className="muted">{formatTime(first.date)}</span>
            <p>{first.summary}</p>
          </div>
        </a>
      )}
      <ul className="news-list">
        {(showFeatured ? rest : visible).map((item) => (
          <li key={item.link}>
            <a href={item.link} target="_blank" rel="noopener noreferrer" title={item.title}>
              {item.title}
            </a>
            <span className="muted">{formatTime(item.date)}</span>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="pager">
          <button className="link" disabled={current === 0} onClick={() => setPage(current - 1)}>
            ‹
          </button>
          <span>
            {current + 1}/{pages}
          </span>
          <button
            className="link"
            disabled={current === pages - 1}
            onClick={() => setPage(current + 1)}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

/** Heute: "8:55", sonst "28 Nov". */
function formatTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
