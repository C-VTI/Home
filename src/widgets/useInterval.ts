import { useEffect, useRef } from "react";

/** Ruft `callback` regelmässig auf – aber nur, solange der Tab sichtbar ist. */
export function useInterval(callback: () => void, ms: number) {
  const saved = useRef(callback);
  saved.current = callback;

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") saved.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms]);
}
