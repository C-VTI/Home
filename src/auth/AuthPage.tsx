import { type FormEvent, type ReactNode, useState } from "react";
import { api, errorMessage, type User } from "../api";

type Mode = "login" | "register" | "forgot";

/** Anmelden, Registrieren und "Passwort vergessen" auf einer Seite. */
export function AuthPage({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <Card title="Check your inbox">
        <p>
          We sent a link to <strong>{sentTo}</strong>. Open it to continue.
        </p>
        <button className="link" onClick={() => setSentTo(null)}>
          Back
        </button>
      </Card>
    );
  }

  if (mode === "login") {
    return (
      <Card title="Sign in">
        <LoginForm onSignedIn={onSignedIn} />
        <p className="switch">
          <button className="link" onClick={() => setMode("forgot")}>
            Forgot password?
          </button>
          <button className="link" onClick={() => setMode("register")}>
            Create account
          </button>
        </p>
      </Card>
    );
  }

  return (
    <Card title={mode === "register" ? "Create account" : "Reset password"}>
      <EmailLinkForm
        path={mode === "register" ? "/auth/register" : "/auth/forgot"}
        button={mode === "register" ? "Send confirmation link" : "Send reset link"}
        onSent={setSentTo}
      />
      <p className="switch">
        <button className="link" onClick={() => setMode("login")}>
          Back to sign in
        </button>
      </p>
    </Card>
  );
}

function LoginForm({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();

  return (
    <form
      onSubmit={run(async () => {
        const { user } = await api<{ user: User }>("/auth/login", { email, password });
        onSignedIn(user);
      })}
    >
      <EmailInput value={email} onChange={setEmail} />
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
      <button disabled={busy}>Sign in</button>
    </form>
  );
}

function EmailLinkForm(props: { path: string; button: string; onSent: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const { busy, error, run } = useSubmit();

  return (
    <form
      onSubmit={run(async () => {
        await api(props.path, { email });
        props.onSent(email);
      })}
    >
      <EmailInput value={email} onChange={setEmail} />
      {error && <p className="error">{error}</p>}
      <button disabled={busy}>{props.button}</button>
    </form>
  );
}

/** Seite hinter dem Link aus der E-Mail: Passwort wählen (nach Registrierung oder Reset). */
export function SetPasswordPage(props: {
  token: string;
  purpose: "verify" | "reset";
  onSignedIn: (user: User) => void;
}) {
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();

  return (
    <Card title={props.purpose === "verify" ? "Choose your password" : "Choose a new password"}>
      <form
        onSubmit={run(async () => {
          const { user } = await api<{ user: User }>("/auth/set-password", {
            token: props.token,
            purpose: props.purpose,
            password,
          });
          props.onSignedIn(user);
        })}
      >
        <PasswordInput value={password} onChange={setPassword} />
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>Save and sign in</button>
      </form>
    </Card>
  );
}

export function PasswordInput(props: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label>
      {props.label ?? "Password"} <small>(at least 8 characters)</small>
      <input
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

function EmailInput(props: { value: string; onChange: (v: string) => void }) {
  return (
    <label>
      Email
      <input
        type="email"
        autoComplete="email"
        required
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="auth">
      <h1>{title}</h1>
      {children}
    </main>
  );
}

/** Gemeinsame Logik für Formulare: Sperre während des Sendens und Fehlermeldung. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}
