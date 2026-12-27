import { type FormEvent, useEffect, useState } from "react";
import { climateHours, type Sensor } from "../../shared/climate";
import {
  type Size,
  sizedTypes,
  type Widget,
  type WidgetConfig,
} from "../../shared/widgets";
import type { ZettelList } from "../../shared/zettel";
import { api, errorMessage } from "../api";
import { knownTags, useTasks } from "../todo/store";
import { TagInput } from "../todo/TaskBits";
import { PlaceSearch } from "../widgets/Weather";
import type { WidgetActions } from "./Page";

/** Farbauswahl: kräftige Töne (helle Schrift) und helle Töne (dunkle Schrift). */
const palette: { label: string; colors: string[] }[] = [
  {
    label: "Strong",
    colors: [
      "#334155", "#1e3a8a", "#3730a3", "#5b21b6", "#86198f", "#9f1239", "#991b1b",
      "#9a3412", "#854d0e", "#3f6212", "#166534", "#065f46", "#115e59", "#155e75",
    ],
  },
  {
    label: "Light",
    colors: [
      "#f4f4f5", "#e2e8f0", "#bfdbfe", "#c7d2fe", "#ddd6fe", "#f5d0fe", "#fecdd3",
      "#fecaca", "#fed7aa", "#fef08a", "#d9f99d", "#bbf7d0", "#a7f3d0", "#a5f3fc",
    ],
  },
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
        {document.documentElement.dataset.theme !== "light" && (
          <p className="hint">Widget colors are only used in the Light theme.</p>
        )}
        <div className="swatches">
          <button
            type="button"
            className={`swatch default${color === null ? " selected" : ""}`}
            title="Theme default"
            onClick={() => setColor(null)}
          >
            A
          </button>
          <input
            type="color"
            title="Custom color"
            value={color ?? "#27272a"}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
        {palette.map((row) => (
          <div className="swatches" key={row.label} aria-label={row.label}>
            {row.colors.map((c) => (
              <button
                type="button"
                key={c}
                className={`swatch${c === color ? " selected" : ""}`}
                style={{ background: c }}
                title={c}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        ))}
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

      {widget.type === "calendar" && (
        <>
          <label>
            Calendar URL (ICS or webcal)
            <input
              type="text"
              inputMode="url"
              required
              placeholder="webcal://…  or  https://…/basic.ics"
              pattern="(https?|webcal)://.+"
              value={(config as WidgetConfig["calendar"]).url}
              onChange={(e) => setConfig({ ...(config as WidgetConfig["calendar"]), url: e.target.value.trim() })}
            />
          </label>
          <p className="hint">
            Google Calendar: Settings → your calendar → “Secret address in iCal format”. iCloud: share
            the calendar as a public calendar and copy the link.
          </p>
          <CountSelect
            label="Number of events"
            value={(config as WidgetConfig["calendar"]).count}
            onChange={(count) => setConfig({ ...(config as WidgetConfig["calendar"]), count })}
          />
        </>
      )}

      {widget.type === "tasks" && (
        <TasksSettings
          config={config as WidgetConfig["tasks"]}
          onChange={(c) => setConfig(c)}
        />
      )}

      {widget.type === "birthdays" && (
        <BirthdaysSettings
          config={config as WidgetConfig["birthdays"]}
          onChange={(c) => setConfig(c)}
        />
      )}

      {widget.type === "climate" && (
        <ClimateSettings
          config={config as WidgetConfig["climate"]}
          onChange={(c) => setConfig(c)}
        />
      )}

      {widget.type === "zettel" && (
        <ZettelListSelect
          config={config as WidgetConfig["zettel"]}
          onChange={(c) => setConfig(c)}
        />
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

/** Tasks-Widget: welche Tags (leer = alle offenen Tasks) und wie viele (F-TODO-09). */
function TasksSettings(props: {
  config: WidgetConfig["tasks"];
  onChange: (config: WidgetConfig["tasks"]) => void;
}) {
  const { config } = props;
  useTasks(); // lädt die Tasks, damit die bestehenden Tags vorgeschlagen werden
  return (
    <>
      <div className="field">
        <span className="field-label">Tags</span>
        <TagInput
          value={config.tags}
          suggestions={knownTags()}
          placeholder="All tasks – or choose tags…"
          onChange={(tags) => props.onChange({ ...config, tags })}
        />
        <p className="hint">Shows open tasks with any of these tags. New tasks added here get them.</p>
      </div>
      <CountSelect
        label="Number of tasks"
        value={config.count}
        onChange={(count) => props.onChange({ ...config, count })}
      />
    </>
  );
}

/** Birthdays-Widget: die Liste und wie viele Tage im Voraus (F-BDAY-01 bis 03). */
function BirthdaysSettings(props: {
  config: WidgetConfig["birthdays"];
  onChange: (config: WidgetConfig["birthdays"]) => void;
}) {
  const { config } = props;
  return (
    <>
      <label>
        People – one per line: Name;Birthday;Anniversary
        <textarea
          className="notes-editor"
          value={config.text}
          maxLength={20_000}
          rows={Math.min(16, Math.max(5, config.text.split("\n").length + 1))}
          placeholder={"Anna Muster;14.03.1985;01.04.2019\nBen;03.11.;\nOma & Opa;;18.09.1965"}
          spellCheck={false}
          onChange={(e) => props.onChange({ ...config, text: e.target.value })}
        />
      </label>
      <p className="hint">
        Dates as DD.MM.YYYY, or DD.MM. without the year. Leave a field empty if you don’t need it. The
        anniversary can be anything: joining the company, a wedding, … Lines starting with # are ignored.
      </p>
      <label>
        Show the next
        <select value={config.days} onChange={(e) => props.onChange({ ...config, days: Number(e.target.value) })}>
          {[3, 7, 14, 30, 60, 90].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Raumklima-Widget: welcher Sensor und welcher Zeitraum zuerst (F-CLIM-03). */
function ClimateSettings(props: {
  config: WidgetConfig["climate"];
  onChange: (config: WidgetConfig["climate"]) => void;
}) {
  const { config } = props;
  const [sensors, setSensors] = useState<Sensor[] | null>(null);
  useEffect(() => {
    api<{ sensors: Sensor[] }>("/sensors")
      .then((r) => setSensors(r.sensors))
      .catch(() => setSensors([]));
  }, []);

  if (!sensors) return null;
  if (!sensors.length) return <p className="hint">No sensors yet. Add one in Settings → Sensors first.</p>;
  return (
    <>
      <label>
        Sensor
        <select
          value={config.sensorId ?? ""}
          required
          onChange={(e) => props.onChange({ ...config, sensorId: e.target.value || null })}
        >
          <option value="">Choose a sensor…</option>
          {sensors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Default time range
        <select
          value={config.hours}
          onChange={(e) =>
            props.onChange({ ...config, hours: Number(e.target.value) as WidgetConfig["climate"]["hours"] })
          }
        >
          {climateHours.map((h) => (
            <option key={h} value={h}>
              {h === 168 ? "7 days" : `${h} hours`}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Zettel-Widget: welche Einkaufsliste (F-ZET-02). */
function ZettelListSelect(props: {
  config: WidgetConfig["zettel"];
  onChange: (config: WidgetConfig["zettel"]) => void;
}) {
  const [lists, setLists] = useState<ZettelList[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ lists: ZettelList[] }>("/zettel/lists")
      .then((r) => setLists(r.lists))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <p className="hint">{error}</p>;
  if (!lists) return <p className="hint">Loading lists…</p>;
  if (!lists.length) return <p className="hint">No shopping lists yet. Create one in the Zettel app first.</p>;
  return (
    <label>
      List
      <select
        // Eine in Zettel gelöschte Liste erscheint als "nicht gewählt"
        value={lists.some((l) => l.id === props.config.listId) ? props.config.listId! : ""}
        required
        onChange={(e) => props.onChange({ listId: e.target.value || null })}
      >
        <option value="">Choose a list…</option>
        {lists.map((l) => (
          <option key={l.id} value={l.id}>
            {l.title} ({l.open} open)
          </option>
        ))}
      </select>
    </label>
  );
}

/** Anzahl angezeigter Einträge (Kalender, Tasks). */
function CountSelect(props: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(Number(e.target.value))}>
        {[3, 5, 8, 10, 15, 20, 30].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}
