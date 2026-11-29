import { useEffect, useState } from "react";
import type { WidgetConfig, WidgetOf } from "../../shared/widgets";
import { useInterval } from "./useInterval";

/** Wetter von Open-Meteo (E-04), direkt aus dem Browser abgefragt – kein API-Key nötig. */

type Forecast = {
  current: { temperature_2m: number; apparent_temperature: number; weather_code: number };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
  };
};

const REFRESH_MS = 30 * 60 * 1000;
/** Anzahl Vorhersage-Tage je Grösse (F-WX-03). */
const forecastDays = { S: 0, M: 3, L: 5 };

export function WeatherWidget({ widget }: { widget: WidgetOf<"weather"> }) {
  const { place, latitude, longitude } = widget.config;
  const [data, setData] = useState<Forecast | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    if (latitude === null || longitude === null) return;
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: "temperature_2m,apparent_temperature,weather_code",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: "auto",
      forecast_days: "6",
    });
    fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Forecast) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  };
  useEffect(load, [latitude, longitude]);
  useInterval(load, REFRESH_MS);

  if (!place) return <p className="hint">Choose a location in the widget settings (Edit → ⚙).</p>;
  if (failed && !data) return <p className="hint">Weather is not available right now.</p>;
  if (!data) return <p className="hint">Loading…</p>;

  const now = describe(data.current.weather_code);
  const d = data.daily;
  const days = forecastDays[widget.size ?? "M"];

  return (
    <div className="weather">
      <div className="place">{place}</div>
      <div className="now">
        <span className="weather-icon big" aria-hidden>
          {now.icon}
        </span>
        <span className="temp">{Math.round(data.current.temperature_2m)}°</span>
        <div className="now-details">
          <div>{now.label}</div>
          <div className="muted">
            Feels like {Math.round(data.current.apparent_temperature)}° · H{" "}
            {Math.round(d.temperature_2m_max[0]!)}° L {Math.round(d.temperature_2m_min[0]!)}°
          </div>
        </div>
      </div>
      {days > 0 && (
        <table className="forecast">
          <tbody>
            {d.time.slice(1, days + 1).map((day, i) => (
              <tr key={day}>
                <td>{new Date(day).toLocaleDateString("en", { weekday: "short" })}</td>
                <td aria-label={describe(d.weather_code[i + 1]!).label}>
                  {describe(d.weather_code[i + 1]!).icon}
                </td>
                <td className="rain">{d.precipitation_probability_max[i + 1] ?? 0}%</td>
                <td>{Math.round(d.temperature_2m_max[i + 1]!)}°</td>
                <td className="muted">{Math.round(d.temperature_2m_min[i + 1]!)}°</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** WMO-Wettercodes → Symbol und Text. */
function describe(code: number) {
  if (code === 0) return { icon: "☀️", label: "Clear" };
  if (code === 1) return { icon: "🌤️", label: "Mainly clear" };
  if (code === 2) return { icon: "⛅", label: "Partly cloudy" };
  if (code === 3) return { icon: "☁️", label: "Overcast" };
  if (code === 45 || code === 48) return { icon: "🌫️", label: "Fog" };
  if (code >= 51 && code <= 57) return { icon: "🌦️", label: "Drizzle" };
  if (code >= 61 && code <= 67) return { icon: "🌧️", label: "Rain" };
  if (code >= 71 && code <= 77) return { icon: "🌨️", label: "Snow" };
  if (code >= 80 && code <= 82) return { icon: "🌦️", label: "Showers" };
  if (code === 85 || code === 86) return { icon: "🌨️", label: "Snow showers" };
  if (code >= 95) return { icon: "⛈️", label: "Thunderstorm" };
  return { icon: "🌡️", label: "Unknown" };
}

type Place = { name: string; country?: string; admin1?: string; latitude: number; longitude: number };

/** Ort suchen über die Geocoding-API von Open-Meteo (F-WX-01). */
export function PlaceSearch(props: {
  current: string | null;
  onSelect: (config: WidgetConfig["weather"]) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [selected, setSelected] = useState(props.current);

  async function search() {
    if (!query.trim()) return;
    const params = new URLSearchParams({ name: query.trim(), count: "6", language: "en" });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    const data = res.ok ? await res.json() : {};
    setResults(data.results ?? []);
  }

  return (
    <fieldset>
      <legend>Location{selected ? `: ${selected}` : ""}</legend>
      <div className="place-search">
        <input
          value={query}
          placeholder="Search for a place"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
        />
        <button type="button" onClick={search}>
          Find
        </button>
      </div>
      {results && results.length === 0 && <p className="hint">No places found.</p>}
      {results && results.length > 0 && (
        <ul className="place-results">
          {results.map((p) => {
            const name = [p.name, p.admin1, p.country].filter(Boolean).join(", ");
            return (
              <li key={`${p.latitude},${p.longitude}`}>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setSelected(p.name);
                    setResults(null);
                    props.onSelect({ place: p.name, latitude: p.latitude, longitude: p.longitude });
                  }}
                >
                  {name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
