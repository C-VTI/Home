import { type FormEvent, useState } from "react";
import {
  type SearchEngine,
  searchEngines,
  type Size,
  sizedTypes,
  type Widget,
  type WidgetConfig,
} from "../../shared/widgets";
import { errorMessage } from "../api";
import { PlaceSearch } from "../widgets/Weather";
import type { WidgetActions } from "./Page";

const palette: (string | null)[] = [
  null,
  "#52525b",
  "#1e3a8a",
  "#166534",
  "#7c2d12",
  "#7f1d1d",
  "#581c87",
  "#facc15",
  "#f4f4f5",
];

/** Einstellungen eines Widgets: Titel, Farbe, Transparenz, Grösse und typabhängige Optionen. */
export function WidgetSettings(props: { widget: Widget; actions: WidgetActions; onClose: () => void }) {
  const { widget, actions } = props;
  const [title, setTitle] = useState(widget.title);
  const [color, setColor] = useState(widget.color);
  const [opacity, setOpacity] = useState(widget.opacity);
  const [size, setSize] = useState<Size>(widget.size ?? "M");
  const [config, setConfig] = useState<WidgetConfig[keyof WidgetConfig]>(widget.config);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await actions.update(widget.id, {
        title,
        color,
        opacity,
        ...(sizedTypes.includes(widget.type) ? { size } : {}),
        config,
      });
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete the widget “${widget.title}”?`)) return;
    await actions.remove(widget.id);
  }

  return (
    <form className="widget-settings" onSubmit={save}>
      <label>
        Title
        <input value={title} maxLength={100} required onChange={(e) => setTitle(e.target.value)} />
      </label>

      <fieldset>
        <legend>Color</legend>
        <div className="swatches">
          {palette.map((c) => (
            <button
              type="button"
              key={c ?? "default"}
              className={`swatch${c === color ? " selected" : ""}`}
              style={{ background: c ?? "var(--surface)" }}
              title={c ?? "Theme default"}
              onClick={() => setColor(c)}
            >
              {c === null ? "A" : ""}
            </button>
          ))}
          <input
            type="color"
            title="Custom color"
            value={color ?? "#27272a"}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
      </fieldset>

      <label>
        Opacity: {opacity}%
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))}
        />
      </label>

      {sizedTypes.includes(widget.type) && (
        <fieldset>
          <legend>Size</legend>
          <div className="segmented">
            {(["S", "M", "L"] as const).map((s) => (
              <button
                type="button"
                key={s}
                className={s === size ? "selected" : ""}
                onClick={() => setSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {widget.type === "search" && (
        <label>
          Search engine
          <select
            value={(config as WidgetConfig["search"]).engine}
            onChange={(e) => setConfig({ engine: e.target.value as SearchEngine })}
          >
            {Object.entries(searchEngines).map(([key, engine]) => (
              <option key={key} value={key}>
                {engine.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {widget.type === "news" && (
        <label>
          Feed URL (RSS or Atom)
          <input
            type="url"
            required
            value={(config as WidgetConfig["news"]).feedUrl}
            onChange={(e) => setConfig({ feedUrl: e.target.value })}
          />
        </label>
      )}

      {widget.type === "weather" && (
        <PlaceSearch
          current={(config as WidgetConfig["weather"]).place}
          onSelect={(place) => setConfig(place)}
        />
      )}

      {error && <p className="error">{error}</p>}
      <div className="settings-actions">
        <button disabled={busy}>Save</button>
        <button type="button" className="link danger-link" onClick={remove}>
          Delete widget
        </button>
      </div>
    </form>
  );
}
