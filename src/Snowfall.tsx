import { type CSSProperties, useMemo } from "react";

const FLAKES = 50;

/**
 * Fallende Schneeflocken für das Winter-Theme. Reines CSS (transform-Animation), liegt hinter den
 * Widgets und fängt keine Klicks ab. Bei "Bewegung reduzieren" ausgeblendet (siehe styles.css).
 */
export function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKES }, () => ({
        left: `${Math.random() * 100}%`,
        size: `${3 + Math.random() * 5}px`,
        duration: `${9 + Math.random() * 12}s`,
        // negative Verzögerung: Flocken sind beim Laden schon über den ganzen Bildschirm verteilt
        delay: `${-Math.random() * 20}s`,
        drift: `${(Math.random() * 2 - 1) * 60}px`,
        opacity: 0.55 + Math.random() * 0.45,
      })),
    [],
  );

  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: f.duration,
              animationDelay: f.delay,
              "--drift": f.drift,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
