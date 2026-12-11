import type { OverlayMode } from "@/renderer/overlay.js";

/**
 * The controls bar's words (Step163): scenario titles, overlay legends, the
 * reset confirmation and the events knob. The bar decides what is shown and
 * enabled; this file decides what it says.
 */

/**
 * The events cursor, in the player's words. The domain names its three
 * frequencies by id (`rare | normal | frequent`) and the bar showed them
 * verbatim, in English, on the one screen that is French.
 */
const EVENT_FREQUENCY_LABEL: Record<string, string> = {
  rare: "rare",
  normal: "normale",
  frequent: "fréquente",
};

export const CONTROLS_COPY = {
  barBuild: "Construire",
  barTools: "Outils",
  barSession: "Session",
  barSpeed: "Vitesse",
  overlayMenu: "Calques",
  overlayMenuTitle:
    "Ouvre les calques de la carte : emploi, causes, gisements, nourriture, eau, pollution, population, logistique.",
  save: "Sauver",
  load: "Charger",
  reset: "Effacer la colonie sauvegardée",
  resetArmed: "Confirmer l'effacement ?",
  resetArmedTitle: "Clique encore pour effacer la colonie sauvegardée",
  eventsOn: "Événements : oui",
  eventsOff: "Événements : non",
  frequency: (frequency: string) =>
    `Fréquence : ${EVENT_FREQUENCY_LABEL[frequency] ?? frequency}`,
  paletteGroups: {
    living: "Habitat & survie",
    industry: "Production & logistique",
  },
  roadName: "Route",
  roadPrice: (perCell: number) => `${String(perCell)}$`,
  roadTitleFree:
    "Route gratuite : relie un bâtiment au Centre — sans route, un poste ne peut pas être staffé.",
  roadTitlePriced: (perCell: number) =>
    `Route à ${String(perCell)}$ la case : relie un bâtiment au Centre — sans route, un poste ne peut pas être staffé.`,
} as const;

export const SCENARIO_COPY = {
  d2: {
    label: "Colonie du jour 0",
    title:
      "Nouvelle partie : la colonie du jour 0 — 22 bâtiments, 10 routes, 10 colons, aucun atelier (l'âge 1 est l'âge de pierre).",
  },
  empty: {
    label: "Plateau vide",
    title: "Nouvelle partie : un plateau nu — le Centre de colonie seul, sans route ni colon.",
  },
  village: {
    label: "Village vide",
    title:
      "Nouvelle partie : le village vide — 5 colons et le kit de départ, à toi de poser le Centre puis les maisons.",
  },
} as const;

/** Overlay legend tooltips (states only). */
export const OVERLAY_LEGENDS: Record<OverlayMode, string> = {
  none: "Aucune teinte d'overlay",
  staffing: "Emploi : vert occupé · ambre sans ouvrier ou sans route · gris au repos",
  causes:
    "Causes : un panneau par poste qui ne produit pas — 1 barre sans ouvrier · 2 barres sans matière · 3 barres sans outil · barre et point sans route",
  deposits: "Gisements : les marqueurs donnent le bois/pierre restant",
  food: "Nourriture : les fermes montrent le bilan de la colonie — vert ok · ambre déficit · gris à l'arrêt",
  water: "Eau : les puits montrent le bilan d'eau de la colonie — vert ok · ambre déficit · gris à l'arrêt",
  pollution:
    "Pollution : émetteurs verts propres (qualité ≥ 50) · ambre sales (qualité < 50) · gris inactifs · parcs verts actifs",
  population:
    "Population : maisons vertes tant que la croissance est possible · ambre quand les couchages sont pleins · gris au repos",
  logistics:
    "Logistique : hubs (entrepôts, Centre) verts · sites d'extraction verts au plein taux · ambre dégradés par la distance à l'entrepôt · gris inactifs",
};

export const OVERLAY_LABEL: Record<OverlayMode, string> = {
  none: "Aucun overlay",
  staffing: "Emploi",
  causes: "Causes",
  deposits: "Gisements",
  food: "Nourriture",
  water: "Eau",
  pollution: "Pollution",
  population: "Population",
  logistics: "Logistique",
};
