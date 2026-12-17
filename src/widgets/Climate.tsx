import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type ClimateData,
  type ClimateHours,
  type ClimatePoint,
  co2Level,
  READING_INTERVAL_S,
} from "../../shared/climate";
import type { WidgetOf } from "../../shared/widgets";
import { api, ApiError } from "../api";
import { useInterval } from "./useInterval";

/** Raumklima eines Sensors: aktuelle Werte und Verlauf (F-CLIM-03). */

type Metric = "co2" | "temperature" | "humidity";

const metrics: Record<Metric, { label: string; unit: string; format: (v: number) => string }> = {
  co2: { label: "CO₂", unit: "ppm", format: (v) => String(Math.round(v)) },
  temperature: { label: "Temperature", unit: "°C", format: (v) => v.toFixed(1) },
  humidity: { label: "Humidity", unit: "%", format: (v) => String(Math.round(v)) },
};

const ranges: { hours: ClimateHours; label: string }[] = [
  { hours: 6, label: "6 h" },
  { hours: 24, label: "24 h" },
  { hours: 168, label: "7 d" },
];

/** Ohne Messung seit dieser Zeit gilt der Sensor als still (dreimal das Messintervall). */
const STALE_S = 3 * READING_INTERVAL_S;
const chartHeight = { S: 0, M: 120, L: 200 };

export function ClimateWidget({ widget }: { widget: WidgetOf<"climate"> }) {
  const { sensorId } = widget.config;
  const [hours, setHours] = useState<ClimateHours>(widget.config.hours);
  const [metric, setMetric] = useState<Metric>("co2");
  const [data, setData] = useState<ClimateData | null>(null);
  const [error, setError] = useState<"missing" | "failed" | null>(null);

  useEffect(() => setHours(widget.config.hours), [widget.config.hours]);

  const load = () => {
    if (!sensorId) return;
    api<ClimateData>(`/climate?sensor=${encodeURIComponent(sensorId)}&hours=${hours}`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError && err.status === 404 ? "missing" : "failed"));
  };
  useEffect(load, [sensorId, hours]);
  useInterval(load, READING_INTERVAL_S * 1000);

  if (!sensorId || error === "missing")
    return <p className="hint">Choose a sensor in the widget settings (Edit → ⚙). Sensors are added in Settings.</p>;
  if (error && !data) return <p className="hint">Room climate is not available right now.</p>;
  if (!data) return <p className="hint">Loading…</p>;

  const { latest } = data;
  const height = chartHeight[widget.size ?? "M"];
  const values = data.points.filter((p) => p[metric] !== null);

  return (
    <div className="climate">
      <div className="climate-now">
        {(Object.keys(metrics) as Metric[]).map((m) => {
          const value = latest?.[m] ?? null;
          const level = m === "co2" && value !== null ? co2Level(value) : null;
          return (
            <button
              type="button"
              key={m}
              className={`climate-tile${m === metric ? " selected" : ""}`}
              aria-pressed={m === metric}
              title={`Show ${metrics[m].label} history`}
              disabled={height === 0}
              onClick={() => setMetric(m)}
            >
              <span className="climate-label">{metrics[m].label}</span>
              <span className="climate-value">
                {value === null ? "–" : metrics[m].format(value)}
                <small> {metrics[m].unit}</small>
              </span>
              {level && (
                <span className={`co2-level co2-${level.level}`}>
                  <span className="co2-dot" aria-hidden />
                  {level.label}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {height > 0 && (
        <>
          <div className="climate-ranges segmented" role="group" aria-label="Time range">
            {ranges.map((r) => (
              <button
                type="button"
                key={r.hours}
                className={r.hours === hours ? "selected" : ""}
                aria-pressed={r.hours === hours}
                onClick={() => setHours(r.hours)}
              >
                {r.label}
              </button>
            ))}
          </div>
          {values.length ? (
            <Chart points={values} metric={metric} hours={hours} step={data.step} height={height} />
          ) : (
            <p className="hint climate-empty" style={{ height }}>
              No readings in this period.
            </p>
          )}
        </>
      )}
      <Freshness at={latest?.t ?? null} />
    </div>
  );
}

function Freshness({ at }: { at: number | null }) {
  const [, tick] = useState(0);
  useInterval(() => tick((n) => n + 1), 60_000);
  if (at === null) return <p className="hint climate-fresh">No readings yet. Is the sensor running?</p>;
  const ago = Date.now() / 1000 - at;
  const text = `Updated ${formatAgo(ago)}`;
  return <p className={`hint climate-fresh${ago > STALE_S ? " stale" : ""}`}>{ago > STALE_S ? `⚠ ${text}` : text}</p>;
}

function formatAgo(seconds: number) {
  if (seconds < 90) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 48 * 3600) return `${Math.round(seconds / 3600)} h ago`;
  return `${Math.round(seconds / 86400)} days ago`;
}

// ── Diagramm ─────────────────────────────────────────────────

const PAD = { top: 8, right: 8, bottom: 20, left: 36 };

/** Linie einer Kennzahl über den Zeitraum; Lücken (Sensor aus) unterbrechen die Linie. */
function Chart(props: { points: ClimatePoint[]; metric: Metric; hours: ClimateHours; step: number; height: number }) {
  const { points, metric, hours, step, height } = props;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => setHover(null), [metric, hours]);

  const now = Date.now() / 1000;
  const x0 = now - hours * 3600;
  const values = points.map((p) => p[metric]!);
  const [lo, hi] = yDomain(metric, Math.min(...values), Math.max(...values));
  const ticks = niceTicks(lo, hi);
  const yMin = Math.min(lo, ticks[0]!);
  const yMax = Math.max(hi, ticks.at(-1)!);

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - x0) / (now - x0)) * plotW;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  // Linie in Stücke teilen, wo mehr als 2.5 Intervalle fehlen
  const segments: ClimatePoint[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || p.t - points[i - 1]!.t > step * 2.5) segments.push([]);
    segments.at(-1)!.push(p);
  });
  const line = (seg: ClimatePoint[]) => seg.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p[metric]!).toFixed(1)}`).join("");
  const baseline = PAD.top + plotH;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(points[i]!.t) - px) < Math.abs(x(points[best]!.t) - px)) best = i;
    setHover(best);
  }

  const hovered = hover === null ? null : points[hover];
  const unit = metrics[metric].unit;
  const refLines = metric === "co2" ? [1000, 1600].filter((v) => v > yMin && v < yMax) : [];

  return (
    <div className="climate-chart" ref={box} style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${metrics[metric].label} over the last ${hours} hours`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((v) => (
            <g key={v} className="chart-grid">
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} />
              <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end">
                {metrics[metric].format(v)}
              </text>
            </g>
          ))}
          {refLines.map((v) => (
            <line key={v} className="chart-ref" x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} />
          ))}
          {timeTicks(x0, now, hours).map((t) => (
            <text key={t} className="chart-axis" x={x(t)} y={height - 4} textAnchor="middle">
              {formatTick(t, hours)}
            </text>
          ))}
          {segments.map((seg) =>
            seg.length > 1 ? (
              <g key={seg[0]!.t}>
                <path
                  className="chart-area"
                  d={`${line(seg)}L${x(seg.at(-1)!.t).toFixed(1)},${baseline}L${x(seg[0]!.t).toFixed(1)},${baseline}Z`}
                />
                <path className="chart-line" d={line(seg)} />
              </g>
            ) : (
              <circle key={seg[0]!.t} className="chart-dot" cx={x(seg[0]!.t)} cy={y(seg[0]![metric]!)} r={2.5} />
            ),
          )}
          {hovered && (
            <g className="chart-hover">
              <line x1={x(hovered.t)} x2={x(hovered.t)} y1={PAD.top} y2={baseline} />
              <circle cx={x(hovered.t)} cy={y(hovered[metric]!)} r={4} />
            </g>
          )}
        </svg>
      )}
      {hovered && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(Math.max(x(hovered.t), 60), width - 60),
            top: Math.max(0, y(hovered[metric]!) - 44),
          }}
        >
          <strong>
            {metrics[metric].format(hovered[metric]!)} {unit}
          </strong>
          <span>{formatPointTime(hovered.t, step)}</span>
        </div>
      )}
    </div>
  );
}

/** Wertebereich: CO₂ zeigt immer bis mindestens 1000 ppm, damit die Stufe "lüften" einzuordnen ist. */
function yDomain(metric: Metric, min: number, max: number): [number, number] {
  if (metric === "co2") return [Math.min(400, min), Math.max(1100, max * 1.05)];
  const span = Math.max(max - min, metric === "temperature" ? 2 : 10);
  const mid = (min + max) / 2;
  return [mid - span * 0.6, mid + span * 0.6];
}

/** 3–5 runde Werte zwischen lo und hi. */
function niceTicks(lo: number, hi: number) {
  const raw = (hi - lo) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Beschriftung der Zeitachse auf runden Stunden bzw. um Mitternacht. */
function timeTicks(from: number, to: number, hours: ClimateHours) {
  const every = hours === 6 ? 2 : hours === 24 ? 6 : 24;
  const ticks: number[] = [];
  const d = new Date(from * 1000);
  d.setMinutes(0, 0, 0);
  if (hours === 168) d.setHours(0);
  while (d.getTime() / 1000 <= to) {
    const t = d.getTime() / 1000;
    if (t > from + 1800 && t < to - 1800 && d.getHours() % every === 0) ticks.push(t);
    d.setHours(d.getHours() + (hours === 168 ? 24 : 1));
  }
  return ticks;
}

const formatTick = (t: number, hours: ClimateHours) =>
  new Date(t * 1000).toLocaleString("en-GB", hours === 168 ? { weekday: "short" } : { hour: "2-digit", minute: "2-digit" });

function formatPointTime(t: number, step: number) {
  const d = new Date(t * 1000);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return step >= 3600 ? `${day}, ${time}–${String((d.getHours() + 1) % 24).padStart(2, "0")}:00` : `${day}, ${time}`;
}
