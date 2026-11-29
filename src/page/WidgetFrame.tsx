import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import type { Widget } from "../../shared/widgets";
import type { WidgetActions } from "./Page";
import { WidgetSettings } from "./WidgetSettings";

/** Rahmen eines Widgets: Titel, Farbe/Transparenz, im Bearbeiten-Modus das Einstellungs-Symbol. */
export function WidgetFrame(props: {
  widget: Widget;
  editing: boolean;
  /** Im Bearbeiten-Modus auf grossen Bildschirmen: Kopfzeile dient als Griff zum Verschieben. */
  dragHandle?: HTMLAttributes<HTMLElement>;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  actions: WidgetActions;
  children: ReactNode;
}) {
  const { widget, editing } = props;
  const style = {
    "--widget-bg": `color-mix(in srgb, ${widget.color ?? "var(--surface)"} ${widget.opacity}%, transparent)`,
  } as CSSProperties;

  return (
    <section
      className={`widget widget-${widget.type} size-${widget.size ?? "auto"}${editing ? " editing" : ""}`}
      data-tone={widget.color ? (isLight(widget.color) ? "light" : "dark") : undefined}
      style={style}
    >
      <header
        className={`widget-header${props.dragHandle ? " drag-handle" : ""}`}
        title={props.dragHandle ? "Drag to move" : undefined}
        {...props.dragHandle}
      >
        <h2>{widget.title}</h2>
        {editing && (
          <button
            className="icon-button"
            title="Widget settings"
            aria-label="Widget settings"
            onClick={props.onToggleSettings}
          >
            {props.settingsOpen ? "✕" : "⚙"}
          </button>
        )}
      </header>
      {props.settingsOpen ? (
        <WidgetSettings widget={widget} actions={props.actions} onClose={props.onToggleSettings} />
      ) : (
        props.children
      )}
    </section>
  );
}

/** Helle eigene Farbe → dunkle Schrift, dunkle eigene Farbe → helle Schrift (unabhängig vom Theme). */
function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! > 160;
}
