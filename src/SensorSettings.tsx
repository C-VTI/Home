import { type FormEvent, useEffect, useState } from "react";
import type { Sensor } from "../shared/climate";
import { api, errorMessage } from "./api";

/** Raumsensoren anlegen, umbenennen, Schlüssel erneuern und löschen (F-CLIM-01). */
export function SensorSettings() {
  const [sensors, setSensors] = useState<Sensor[] | null>(null);
  const [name, setName] = useState("");
  /** Frisch erzeugter Schlüssel: wird nur einmal angezeigt. */
  const [shown, setShown] = useState<{ sensorId: string; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ sensors: Sensor[] }>("/sensors")
      .then((r) => setSensors(r.sensors))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await api<{ sensor: Sensor; key: string }>("/sensors", { name });
      setSensors((s) => [...s!, r.sensor]);
      setShown({ sensorId: r.sensor.id, key: r.key });
      setName("");
    });
  };

  const rename = (sensor: Sensor, newName: string) =>
    run(async () => {
      if (!newName.trim() || newName.trim() === sensor.name) return;
      await api(`/sensors/${sensor.id}`, { name: newName.trim() }, "PATCH");
      setSensors((s) => s!.map((x) => (x.id === sensor.id ? { ...x, name: newName.trim() } : x)));
    });

  const newKey = (sensor: Sensor) =>
    run(async () => {
      if (!confirm(`Create a new key for “${sensor.name}”? The old key stops working right away.`)) return;
      const r = await api<{ key: string }>(`/sensors/${sensor.id}/key`, {});
      setShown({ sensorId: sensor.id, key: r.key });
    });

  const remove = (sensor: Sensor) =>
    run(async () => {
      if (!confirm(`Delete “${sensor.name}” and all its readings? This cannot be undone.`)) return;
      await api(`/sensors/${sensor.id}`, undefined, "DELETE");
      setSensors((s) => s!.filter((x) => x.id !== sensor.id));
      if (shown?.sensorId === sensor.id) setShown(null);
    });

  return (
    <section className="settings-group">
      <div>
        <h2>Sensors</h2>
        <p className="hint">
          Room sensors such as an Oxocard send their readings here. Show them on a page with the Room climate widget.
        </p>
      </div>

      {sensors?.map((sensor) => (
        <div key={sensor.id} className="sensor">
          <div className="sensor-row">
            <input
              aria-label="Sensor name"
              defaultValue={sensor.name}
              maxLength={40}
              onBlur={(e) => rename(sensor, e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
            <button type="button" className="link" onClick={() => newKey(sensor)}>
              New key
            </button>
            <button type="button" className="link danger-link" onClick={() => remove(sensor)}>
              Delete
            </button>
          </div>
          <p className="hint">
            {sensor.lastReadingAt
              ? `Last reading ${new Date(sensor.lastReadingAt * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`
              : "No readings yet"}
          </p>
          {shown?.sensorId === sensor.id && <KeyBox sensorKey={shown.key} onDone={() => setShown(null)} />}
        </div>
      ))}

      <form className="sensor-row" onSubmit={add}>
        <input
          aria-label="New sensor name"
          placeholder="Room name, e.g. Living room"
          value={name}
          maxLength={40}
          required
          onChange={(e) => setName(e.target.value)}
        />
        <button>Add sensor</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** Schlüssel und Adresse zum Eintragen im Programm der Oxocard. */
function KeyBox({ sensorKey, onDone }: { sensorKey: string; onDone: () => void }) {
  const url = `${location.origin}/api/climate/readings`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="sensor-key">
      <p>
        <strong>Copy this key now.</strong> It is shown only once.
      </p>
      <div className="sensor-row">
        <input readOnly value={sensorKey} aria-label="Sensor key" onFocus={(e) => e.target.select()} />
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(sensorKey);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="hint">
        The sensor sends a POST request to <code>{url}</code> with the header{" "}
        <code>Authorization: Bearer &lt;key&gt;</code> and a JSON body like{" "}
        <code>{'{"co2": 812, "temperature": 21.4, "humidity": 45.2}'}</code>, every 5 minutes.
      </p>
      <button type="button" className="link" onClick={onDone}>
        Done
      </button>
    </div>
  );
}
