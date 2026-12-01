import { useState } from "react";
import { api } from "./api";
import { PasswordInput, useSubmit } from "./auth/AuthPage";

/** Passwort ändern und Konto löschen (F-AUTH-06). */
export function AccountSettings({ email, onDeleted }: { email: string; onDeleted: () => void }) {
  return (
    <section className="settings-group">
      <div>
        <h2>Account</h2>
        <p className="hint">Signed in as {email}</p>
      </div>
      <ChangePassword />
      <DeleteAccount onDeleted={onDeleted} />
    </section>
  );
}

function ChangePassword() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [done, setDone] = useState(false);
  const { busy, error, run } = useSubmit();

  return (
    <form
      onSubmit={run(async () => {
        await api("/auth/change-password", { currentPassword, newPassword });
        setCurrent("");
        setNew("");
        setDone(true);
      })}
    >
      <h3>Change password</h3>
      <label>
        Current password
        <input
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </label>
      <PasswordInput label="New password" value={newPassword} onChange={setNew} />
      {error && <p className="error">{error}</p>}
      {done && <p>Password changed. Other devices have been signed out.</p>}
      <button disabled={busy}>Change password</button>
    </form>
  );
}

function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();

  return (
    <form
      onSubmit={run(async () => {
        if (!confirm("Delete your account and all its content? This cannot be undone.")) return;
        await api("/auth/delete-account", { password });
        onDeleted();
      })}
    >
      <h3>Delete account</h3>
      <label>
        Password
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="danger" disabled={busy}>
        Delete account
      </button>
    </form>
  );
}
