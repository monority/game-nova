import type { BuildingType } from "@/content/buildings.js";

/**
 * L'ordre de la palette, en deux sections (propriétaire, 2026-12-11 : « il faut
 * les ranger un peu mieux »). Une seule source : la session lit `PALETTE_TYPES`
 * pour savoir ce que l'âge offre, la palette lit les sections pour le dessiner,
 * donc une carte ne peut pas exister dans l'une et pas dans l'autre.
 *
 * La première rangée couvre ce qui fait vivre la colonie, la seconde ce qui la
 * transforme ; la route y entre aussi, puisque c'est un geste de construction
 * comme un autre (elle était rangée avec Sauver/Charger).
 */
export interface PaletteGroup {
  id: "living" | "industry";
  types: BuildingType[];
}

export const PALETTE_GROUPS: PaletteGroup[] = [
  {
    id: "living",
    types: ["colonyCenter", "residence", "gatheringHut", "farm", "well", "park"],
  },
  {
    id: "industry",
    types: ["lumberCamp", "quarry", "workshop", "warehouse"],
  },
];

export const PALETTE_TYPES: BuildingType[] = PALETTE_GROUPS.flatMap(
  (group) => group.types,
);
