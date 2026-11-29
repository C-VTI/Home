import { useEffect, useState } from "react";

type Health = { ok: boolean; db: boolean };

export function App() {
  const [health, setHealth] = useState<Health | "error" | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setHealth)
      .catch(() => setHealth("error"));
  }, []);

  return (
    <main className="page">
      <h1>Home</h1>
      <p>
        API:{" "}
        {health === null
          ? "…"
          : health === "error"
            ? "unreachable"
            : `ok, database ${health.db ? "connected" : "not connected"}`}
      </p>
    </main>
  );
}
