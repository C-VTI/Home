import { useEffect, useState } from "react";
import type { ZettelStatus } from "../shared/zettel";
import { api, errorMessage } from "./api";

/** Ergebnis der Anmeldung bei Zettel (/?zettel=connected oder failed). */
export const zettelResult = () => new URLSearchParams(location.search).get("zettel");

/** Verbindung zur Einkaufslisten-App Zettel (F-ZET-01). */
export function ZettelSettings() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    zettelResult() === "failed" ? "Connecting to Zettel did not work. Please try again." : null,
  );

  useEffect(() => {
    if (zettelResult()) history.replaceState(null, "", "/");
    api<ZettelStatus>("/zettel")
      .then((r) => setConnected(r.connected))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  const connect = () =>
    run(async () => {
      const { url } = await api<{ url: string }>("/zettel/connect", {});
      location.href = url;
    });

  const disconnect = () =>
    run(async () => {
      if (!confirm("Disconnect Zettel? Shopping list widgets stay, but show nothing until you connect again.")) return;
      await api("/zettel", undefined, "DELETE");
      setConnected(false);
    });

  return (
    <section className="settings-group">
      <div>
        <h2>Zettel</h2>
        <p className="hint">
          {connected
            ? "Connected. Show a shopping list on a page with the Zettel widget."
            : "Connect the shopping list app Zettel to show a list on a page and tick off items. Zettel grants access to your whole account there; Home only reads your shopping lists and ticks off items."}
        </p>
      </div>
      {connected === false && (
        <div>
          <button type="button" disabled={busy} onClick={connect}>
            Connect Zettel
          </button>
        </div>
      )}
      {connected && (
        <div>
          <button type="button" className="link danger-link" disabled={busy} onClick={disconnect}>
            Disconnect
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
