import { useEffect, useState } from "react";
import type { Page as PageInfo } from "../shared/widgets";
import { AccountSettings } from "./AccountSettings";
import { api, ApiError, errorMessage, type User } from "./api";
import { Appearance } from "./Appearance";
import { HeaderSearch, SearchSettings } from "./HeaderSearch";
import { AuthPage, SetPasswordPage } from "./auth/AuthPage";
import { BackupSettings } from "./BackupSettings";
import { Icon } from "./icons";
import { Page, WidgetDnd } from "./page/Page";
import { PageBar, pageHref, PageTabs, todoTabHref } from "./page/PageTabs";
import { SensorSettings } from "./SensorSettings";
import { Snowfall } from "./Snowfall";
import { applyTheme, backgroundUrl } from "./theme";
import { TodoView } from "./todo/TodoView";
import { ZettelSettings, zettelResult } from "./ZettelSettings";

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
    // ?page=… aus einem Lesezeichen bleibt nach dem Anmelden erhalten
    if (link) history.replaceState(null, "", "/");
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
  const [view, setView] = useState<"page" | "edit" | "settings">(() =>
    // Rückkehr von der Anmeldung bei Zettel
    zettelResult() ? "settings" : "page",
  );
  const [pages, setPages] = useState<PageInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [slug, setSlug] = useState(pageParam);
  // ToDo-Ansicht statt einer Seite (/?view=todo)
  const [todo, setTodo] = useState(todoParam);
  const [created, setCreated] = useState<string | null>(null);

  useEffect(() => {
    api<{ pages: PageInfo[] }>("/pages")
      .then((r) => setPages(r.pages))
      .catch(() => setFailed(true));
    const onPop = () => {
      setSlug(pageParam());
      setTodo(todoParam());
      // z. B. Klick auf einen Task im Widget: ToDo hat keinen Bearbeiten-Modus
      if (todoParam()) setView((v) => (v === "edit" ? "page" : v));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Ohne ?page= oder bei unbekanntem Namen: erste Seite
  const current = pages?.find((p) => p.slug === slug) ?? pages?.[0];

  useEffect(() => {
    if (!pages || !slug || pages.some((p) => p.slug === slug)) return;
    history.replaceState(null, "", "/");
    setSlug(null);
  }, [pages, slug]);

  useEffect(() => {
    document.title = todo
      ? "ToDo · Home"
      : current && pages!.length > 1
        ? `${current.name} · Home`
        : "Home";
  }, [todo, current?.name, pages?.length]);

  function select(page: PageInfo, replace = false) {
    if (page.id !== current?.id) setCreated(null);
    history[replace ? "replaceState" : "pushState"](null, "", pageHref(page));
    setSlug(page.slug);
    setTodo(false);
  }

  function openTodo() {
    history.pushState(null, "", todoTabHref);
    setTodo(true);
    if (view === "edit") setView("page");
  }

  async function addPage() {
    try {
      const { page } = await api<{ page: PageInfo }>("/pages", { name: "New page" });
      setPages((ps) => [...ps!, page]);
      select(page);
      setCreated(page.id);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  // Ein Drag-&-Drop-Bereich für Seiten-Tabs und Seite: Widgets lassen sich auf den Tab einer anderen Seite ziehen.
  return (
    <WidgetDnd>
      {user.background && (
        <div className="backdrop" style={{ backgroundImage: `url(${backgroundUrl(user.background)})` }} />
      )}
      {user.theme === "winter" && <Snowfall />}
      <div className="page">
        <header className="header">
          {current && view !== "settings" && (
            <PageTabs
              pages={pages!}
              current={current}
              todo={todo}
              editing={view === "edit"}
              onSelect={(p) => select(p)}
              onTodo={openTodo}
              onAdd={addPage}
            />
          )}
          {user.searchEngine && view !== "settings" && <HeaderSearch engine={user.searchEngine} />}
          <div className="topbar">
            {view !== "settings" && !todo && (
              <button
                className={view === "edit" ? "icon-button active" : "icon-button"}
                title={view === "edit" ? "Done" : "Edit page"}
                aria-label={view === "edit" ? "Done" : "Edit page"}
                aria-pressed={view === "edit"}
                onClick={() => setView(view === "edit" ? "page" : "edit")}
              >
                <Icon name={view === "edit" ? "done" : "edit"} />
              </button>
            )}
            <button
              className={view === "settings" ? "icon-button active" : "icon-button"}
              title={view === "settings" ? "Back to page" : "Settings"}
              aria-label={view === "settings" ? "Back to page" : "Settings"}
              aria-pressed={view === "settings"}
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
          </div>
        </header>
        {view === "settings" ? (
          <div className="settings">
            <Appearance user={user} onChange={props.onUserChange} />
            <SearchSettings user={user} onChange={props.onUserChange} />
            <SensorSettings />
            <ZettelSettings />
            <BackupSettings />
            <AccountSettings email={user.email} onDeleted={props.onSignedOut} />
          </div>
        ) : todo ? (
          <TodoView />
        ) : failed ? (
          <p className="empty">Could not load your page. Please reload.</p>
        ) : (
          current && (
            <>
              {view === "edit" && (
                <PageBar
                  key={`bar-${current.id}`}
                  pages={pages!}
                  current={current}
                  autoFocus={created === current.id}
                  onChange={(ps, page) => {
                    setPages(ps);
                    // Gelöscht → Nachbarseite zeigen. Umbenannt → neuen Namen in die URL, aber nur,
                    // wenn die Seite noch angezeigt wird (Umbenennen läuft beim Verlassen des Feldes).
                    if (page.id !== current.id) select(page, true);
                    else if (page.slug !== current.slug && pageParam() === current.slug) select(page, true);
                  }}
                />
              )}
              <Page
                key={current.id}
                pageId={current.id}
                editing={view === "edit"}
              />
            </>
          )
        )}
      </div>
    </WidgetDnd>
  );
}

function pageParam() {
  return new URLSearchParams(location.search).get("page");
}

function todoParam() {
  return new URLSearchParams(location.search).get("view") === "todo";
}
