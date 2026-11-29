import { useEffect, useState } from "react";
import { AccountSettings } from "./AccountSettings";
import { api, ApiError, type User } from "./api";
import { Appearance } from "./Appearance";
import { AuthPage, SetPasswordPage } from "./auth/AuthPage";
import { Icon } from "./icons";
import { Page } from "./page/Page";
import { Snowfall } from "./Snowfall";
import { applyTheme, backgroundUrl } from "./theme";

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

  useEffect(() => {
    if (user) applyTheme(user.theme);
  }, [user?.theme]);

  const signedIn = (u: User) => {
    history.replaceState(null, "", "/");
    setUser(u);
  };

  if (error) return <p className="page">Home is not reachable right now. Please reload.</p>;
  if (user === undefined) return null;
  if (user) return <HomePage user={user} onUserChange={setUser} onSignedOut={() => setUser(null)} />;
  if (link) return <SetPasswordPage {...link} onSignedIn={signedIn} />;
  return <AuthPage onSignedIn={signedIn} />;
}

function HomePage(props: { user: User; onUserChange: (u: User) => void; onSignedOut: () => void }) {
  const { user } = props;
  const [view, setView] = useState<"page" | "edit" | "settings">("page");

  return (
    <>
      {user.background && (
        <div className="backdrop" style={{ backgroundImage: `url(${backgroundUrl(user.background)})` }} />
      )}
      {user.theme === "winter" && <Snowfall />}
      <div className="page">
        <header className="topbar">
          <span className="muted">{user.email}</span>
          {view !== "settings" && (
            <button
              className={view === "edit" ? "" : "secondary"}
              onClick={() => setView(view === "edit" ? "page" : "edit")}
            >
              {view === "edit" ? "Done" : "Edit"}
            </button>
          )}
          <button
            className="icon-button"
            title={view === "settings" ? "Back to page" : "Settings"}
            aria-label={view === "settings" ? "Back to page" : "Settings"}
            onClick={() => setView(view === "settings" ? "page" : "settings")}
          >
            <Icon name={view === "settings" ? "close" : "settings"} />
          </button>
          <button
            className="icon-button"
            title="Sign out"
            aria-label="Sign out"
            onClick={async () => {
              await api("/auth/logout", {});
              props.onSignedOut();
            }}
          >
            <Icon name="signOut" />
          </button>
        </header>
        {view === "settings" ? (
          <div className="settings">
            <Appearance user={user} onChange={props.onUserChange} />
            <AccountSettings onDeleted={props.onSignedOut} />
          </div>
        ) : (
          <Page editing={view === "edit"} />
        )}
      </div>
    </>
  );
}
