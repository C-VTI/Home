/** Typen für die Anbindung der Einkaufslisten-App Zettel, gemeinsam für Frontend und API. */

export type ZettelStatus = { connected: boolean };

/** open: Anzahl offener Artikel. */
export type ZettelList = { id: string; title: string; open: number };

export type ZettelItem = {
  id: string;
  name: string;
  /** Menge mit Einheit, z. B. "2 l", oder "" */
  amount: string;
  note: string;
  /** Abteilung im Laden, z. B. "Obst", oder "" */
  category: string;
};
