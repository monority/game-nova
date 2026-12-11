import type { BuildingType } from "@/content/buildings.js";
import { BUILDING_DETAIL } from "../copy/buildings.js";
import { CONTROLS_COPY } from "../copy/controls.js";
import { paintPaletteButton, paintRoadButton } from "./costLabel.js";
import type { PaletteGroup } from "./paletteOrder.js";

/**
 * Les widgets de la palette (2026-12-11) : une carte de bâtiment, la carte
 * « Route » et le titre d'une section. Sortis de `palette.ts` quand les deux
 * sections ont poussé le fichier au-delà de 300 lignes ; comme les boutons de
 * `costLabel.ts`, ils ne connaissent ni l'âge courant ni la sélection — la
 * palette les peint et les repeint, ce module les fabrique une fois.
 */

/** La couleur du liseré : elle dit la catégorie sans ajouter un titre par carte. */
const BUILDING_GROUP: Record<BuildingType, string> = {
  colonyCenter: "ancrage",
  residence: "habitat",
  gatheringHut: "survie",
  farm: "survie",
  well: "survie",
  workshop: "production",
  lumberCamp: "production",
  quarry: "production",
  warehouse: "production",
  park: "nature",
};

/** Une carte de construction : glyphe, nom entier, prix (peints par costLabel). */
export function createBuildButton(
  type: BuildingType,
  age: number,
  onToggle: (type: BuildingType) => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.dataset.buildType = type;
  button.dataset.group = BUILDING_GROUP[type];
  button.className = "nova-btn nova-card";
  button.title = BUILDING_DETAIL[type];
  paintPaletteButton(button, type, age, null);
  button.addEventListener("click", () => onToggle(type));
  return button;
}

/** La route entre dans la palette comme une carte, pas comme un outil. */
export function createRoadButton(
  age: number,
  onToggle: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.dataset.road = "true";
  button.dataset.group = "routes";
  button.className = "nova-btn nova-card";
  paintRoadButton(button, age);
  button.addEventListener("click", onToggle);
  return button;
}

/** Le titre d'une section de la palette (« Habitat & survie », etc.). */
export function createGroupLabel(group: PaletteGroup): HTMLDivElement {
  const label = document.createElement("div");
  label.className = "nova-palette-group";
  label.dataset.paletteGroup = group.id;
  label.textContent = CONTROLS_COPY.paletteGroups[group.id];
  return label;
}
