import { useRef, useState } from "react";
import type { BackgroundMode } from "../shared/widgets";
import { api, ApiError, errorMessage, type Theme, type User } from "./api";
import { backgroundUrl } from "./theme";

const themes: { id: Theme; name: string; description: string }[] = [
  { id: "light", name: "Light", description: "Bright and clean" },
  { id: "dark", name: "Dark", description: "Black and white" },
  { id: "terminal", name: "Terminal", description: "> green on black_" },
  { id: "winter", name: "Winter", description: "Snow and icicles" },
];

/** Theme und Hintergrund (F-UI-01, F-UI-02). */
export function Appearance({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  return (
    <section className="settings-group">
      <h2>Appearance</h2>
      <ThemePicker user={user} onChange={onChange} />
      <BackgroundPicker user={user} onChange={onChange} />
    </section>
  );
}

function ThemePicker({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const [error, setError] = useState<string | null>(null);

  async function choose(theme: Theme) {
    setError(null);
    const previous = user;
    onChange({ ...user, theme }); // sofort anzeigen
    try {
      const r = await api<{ user: User }>("/settings", { theme }, "PATCH");
      onChange(r.user);
    } catch (err) {
      onChange(previous);
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h3>Theme</h3>
      <div className="theme-picker">
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            data-preview={t.id}
            className={`theme-option${user.theme === t.id ? " selected" : ""}`}
            onClick={() => choose(t.id)}
          >
            <strong>{t.name}</strong>
            <span>{t.description}</span>
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

const backgroundModes: { id: BackgroundMode; name: string }[] = [
  { id: "image", name: "My image" },
  { id: "video", name: "Random video" },
];

/** Eigenes Bild oder zufälliges Video. Das Bild bleibt gespeichert, wenn Videos gewählt sind. */
function BackgroundPicker({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const [error, setError] = useState<string | null>(null);

  async function choose(backgroundMode: BackgroundMode) {
    setError(null);
    const previous = user;
    onChange({ ...user, backgroundMode }); // sofort anzeigen
    try {
      const r = await api<{ user: User }>("/settings", { backgroundMode }, "PATCH");
      onChange(r.user);
    } catch (err) {
      onChange(previous);
      setError(errorMessage(err));
    }
  }

  return (
    <div className="background-picker">
      <h3>Background</h3>
      <div className="segmented" role="group" aria-label="Background">
        {backgroundModes.map((m) => (
          <button
            key={m.id}
            type="button"
            className={m.id === user.backgroundMode ? "selected" : ""}
            aria-pressed={m.id === user.backgroundMode}
            onClick={() => choose(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {user.backgroundMode === "image" ? (
        <ImagePicker user={user} onChange={onChange} />
      ) : (
        <p className="hint">
          Shows a different landscape video each time you open Home. The videos are loaded from vid.usedelight.com.
          {user.background && " Your own image is kept."}
        </p>
      )}
    </div>
  );
}

/** Das eigene Bild: hochladen, ersetzen, entfernen. */
function ImagePicker({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const image = await shrinkImage(file);
      const res = await fetch("/api/settings/background", {
        method: "PUT",
        headers: { "Content-Type": image.type },
        body: image,
      });
      if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error ?? "server_error", res.status);
      const { background } = (await res.json()) as { background: number };
      onChange({ ...user, background });
    } catch (err) {
      setError(err instanceof ApiError ? errorMessage(err) : "This image could not be used.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    await api("/settings/background", undefined, "DELETE");
    onChange({ ...user, background: null });
  }

  return (
    <div>
      {user.background && (
        <img className="background-preview" src={backgroundUrl(user.background)} alt="Current background" />
      )}
      <div className="settings-actions">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : user.background ? "Replace image" : "Upload image"}
        </button>
        {user.background && (
          <button type="button" className="link danger-link" onClick={remove}>
            Remove
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      <p className="hint">Large photos are scaled down automatically.</p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Bild auf max. 2560 px verkleinern und als JPEG unter 1 MB speichern. */
async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= 950_000) return blob;
  }
  throw new Error("image too large");
}
