/**
 * Le bandeau de ressources (Step178) : ses groupes et les infobulles qui
 * expliquent d'où vient chaque stock et ce qu'il paie. Les noms courts
 * (« Bois », « Pierre ») restent dans `player.ts` : c'est le même mot dans le
 * bandeau, dans un prix et dans le cockpit, et deux maisons pour un mot
 * finissent toujours par diverger.
 */

export const RESOURCE_GROUP = {
  materials: "Matières",
  survival: "Vivres",
  economy: "Économie",
} as const;

export const RESOURCE_TITLE = {
  wood: "Bois : coupé par les camps de bûcherons, dépensé par les maisons, l'atelier et le chauffage.",
  stone:
    "Pierre : extraite par les carrières ; elle habille les puits et les entrepôts à partir de l'âge 2.",
  planks:
    "Planches : sciées par les ateliers ; elles paient les constructions de l'âge 2 et l'entretien des grandes maisons.",
  tools:
    "Outils : faits par les ateliers ; ils paient les constructions et la facture des postes.",
  food: "Nourriture : récoltée par les fermes et les huttes. Un colon mange 1 nourriture par tick.",
  water: "Eau : puisée par les puits. Un colon boit 1 eau par tick.",
  money:
    "Argent : impôts et commerce, moins l'entretien des bâtiments et des habitants. La trésorerie ne descend jamais sous zéro.",
} as const;
