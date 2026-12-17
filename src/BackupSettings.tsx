import { useRef, useState } from "react";
import { ApiError, errorMessage } from "./api";

/** Backup als JSON-Datei herunterladen und wieder einspielen (F-BAK). */
export function BackupSettings() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore(file: File) {
    setError(null);
    try {
      const text = await file.text();
      try {
        JSON.parse(text);
      } catch {
        setError("This file is not a backup.");
        return;
      }
      if (!confirm("Replace all your pages, widgets, tasks and settings with this backup? This cannot be undone."))
        return;
      setBusy(true);
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error ?? "server_error", res.status);
      // Neu laden: Seiten, Widgets, Tasks und Einstellungen kommen frisch vom Server.
      location.href = "/";
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError && err.code === "invalid_input"
          ? "This file is not a valid backup."
          : err instanceof ApiError && err.code === "too_large"
            ? "This file is too large."
            : errorMessage(err),
      );
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="settings-group">
      <h2>Backup</h2>
      <div>
        <h3>Export</h3>
        <div className="settings-actions">
          <button type="button" onClick={() => (location.href = "/api/backup")}>
            Download backup
          </button>
        </div>
        <p className="hint">
          Downloads your pages, widgets, bookmarks, tasks, settings and background image as a JSON file. It contains
          private links such as calendar addresses, so keep it somewhere safe.
        </p>
      </div>
      <div>
        <h3>Restore</h3>
        <div className="settings-actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Restoring…" : "Restore from file…"}
          </button>
        </div>
        <p className="hint">Replaces everything in this account with the content of a backup file.</p>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])}
        />
        {error && <p className="error">{error}</p>}
      </div>
    </section>
  );
}
