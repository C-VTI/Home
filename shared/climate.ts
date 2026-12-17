/** Raumklima (F-CLIM): Typen und Grenzwerte, gemeinsam für Frontend und API. */

/** Zeiträume des Verlaufs in Stunden: 6 h und 24 h als Einzelwerte, 7 Tage als Stundenmittel. */
export const climateHours = [6, 24, 168] as const;
export type ClimateHours = (typeof climateHours)[number];

/** Messintervall der Sensoren; längere Lücken unterbrechen die Linie im Verlauf. */
export const READING_INTERVAL_S = 5 * 60;

export type ClimateValues = {
  /** ppm */
  co2: number | null;
  /** °C */
  temperature: number | null;
  /** % relative Feuchte */
  humidity: number | null;
};

/** t: Zeitpunkt in Sekunden seit 1970 */
export type ClimatePoint = ClimateValues & { t: number };

export type Sensor = {
  id: string;
  name: string;
  /** Zeitpunkt der letzten Messung (Sekunden) oder null */
  lastReadingAt: number | null;
};

export type ClimateData = {
  sensor: { id: string; name: string };
  latest: ClimatePoint | null;
  points: ClimatePoint[];
  /** Abstand der Punkte in Sekunden (Messintervall oder 3600 bei Stundenmitteln) */
  step: number;
};

/** CO2-Stufen wie auf der Oxocard: bis 550 ausgezeichnet, bis 1000 gut, bis 1600 lüften, darüber schlecht. */
export const co2Levels = [
  { max: 550, level: "excellent", label: "Excellent" },
  { max: 1000, level: "good", label: "Good" },
  { max: 1600, level: "ventilate", label: "Ventilate" },
  { max: Infinity, level: "poor", label: "Poor" },
] as const;

export type Co2Level = (typeof co2Levels)[number]["level"];

export const co2Level = (ppm: number) => co2Levels.find((l) => ppm <= l.max)!;
