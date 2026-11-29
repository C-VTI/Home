import { useEffect, useState } from "react";
import { AccountSettings } from "./AccountSettings";
import { api, ApiError, type User } from "./api";
import { AuthPage, SetPasswordPage } from "./auth/AuthPage";
import { Page } from "./page/Page";

/** Links aus E-Mails: /verify?token=… und /reset?token=… */
function emailLink() {
  const token = new URLSearchParams(location.search).get("token");
  if (!token) return null;
  if (location.pathname === "/verify") return { token, purpose: "verify" as const };
  if (location.pathname === "/reset") return { token, purpose: "reset" as const };
  return null;
}

export function App() {
  const [link] = useState(emailLink);
  // undefined = wird noch geladen, null = nicht angemeldet
  const [user, setUser] = useState<User | null | undefined>(link ? null : undefined);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (link) return;
    api<{ user: User }>("/auth/me")
      .then((r) => setUser(r.user))
      .catch((err) => (err instanceof ApiError && err.status === 401 ? setUser(null) : setError(true)));
  }, [link]);

  const signedIn = (u: User) => {
    history.replaceState(null, "", "/");
    setUser(u);
  };

  if (error) return <p className="page">Home is not reachable right now. Please reload.</p>;
  if (user === undefined) return null;
  if (user) return <HomePage user={user} onSignedOut={() => setUser(null)} />;
  if (link) return <SetPasswordPage {...link} onSignedIn={signedIn} />;
  return <AuthPage onSignedIn={signedIn} />;
}

function HomePage({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [view, setView] = useState<"page" | "edit" | "account">("page");

  return (
    <div className="page">
      <header className="topbar">
        <span className="muted">{user.email}</span>
        {view !== "account" && (
          <button
            className={view === "edit" ? "" : "secondary"}
            onClick={() => setView(view === "edit" ? "page" : "edit")}
          >
            {view === "edit" ? "Done" : "Edit"}
          </button>
        )}
        <button className="link" onClick={() => setView(view === "account" ? "page" : "account")}>
          {view === "account" ? "Back to page" : "Account"}
        </button>
        <button
          className="link"
          onClick={async () => {
            await api("/auth/logout", {});
            onSignedOut();
          }}
        >
          Sign out
        </button>
      </header>
      {view === "account" ? (
        <AccountSettings onDeleted={onSignedOut} />
      ) : (
        <Page editing={view === "edit"} />
      )}
    </div>
  );
}
