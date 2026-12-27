import { type ReactNode, useState } from "react";
import { AccountSettings } from "./AccountSettings";
import type { User } from "./api";
import { Appearance } from "./Appearance";
import { BackupSettings } from "./BackupSettings";
import { SearchSettings } from "./HeaderSearch";
import { SensorSettings } from "./SensorSettings";
import { ZettelSettings, zettelResult } from "./ZettelSettings";

/** Einstellungen: rechts (auf dem iPhone oben) die Bereiche, angezeigt wird nur der gewählte (F-UI-04). */
export function Settings(props: { user: User; onUserChange: (user: User) => void; onSignedOut: () => void }) {
  const { user, onUserChange } = props;
  // Rückkehr von der Anmeldung bei Zettel: gleich dessen Bereich zeigen
  const [selected, setSelected] = useState(() => (zettelResult() ? "Zettel" : "Appearance"));

  const sections: { name: string; content: ReactNode }[] = [
    { name: "Appearance", content: <Appearance user={user} onChange={onUserChange} /> },
    { name: "Search", content: <SearchSettings user={user} onChange={onUserChange} /> },
    { name: "Sensors", content: <SensorSettings /> },
    { name: "Zettel", content: <ZettelSettings /> },
    { name: "Backup", content: <BackupSettings /> },
    { name: "Account", content: <AccountSettings email={user.email} onDeleted={props.onSignedOut} /> },
  ];

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings">
        {sections.map((s) => (
          <button
            type="button"
            key={s.name}
            aria-current={s.name === selected ? "true" : undefined}
            onClick={() => setSelected(s.name)}
          >
            {s.name}
          </button>
        ))}
      </nav>
      {/* Nur ausgeblendet: Eingaben und ein neuer Sensor-Schlüssel (einmal sichtbar) überstehen den Wechsel. */}
      <div className="settings-content">
        {sections.map((s) => (
          <div key={s.name} hidden={s.name !== selected}>
            {s.content}
          </div>
        ))}
      </div>
    </div>
  );
}
