import type { BuildingType } from "@/content/buildings.js";

/**
 * Les glyphes des bâtiments (Step178) : un dessin par type, pour que la palette
 * nomme un bâtiment deux fois — par le mot et par la silhouette. Comme les
 * icônes de ressources, le dessin vit dans `nova.css` (masque data-URI) et ce
 * module ne nomme que le type : un seul nœud, il hérite de `currentColor`, et
 * aucune géométrie ne traîne dans TypeScript.
 *
 * La couleur vient de la catégorie (habitat, survie, production, nature,
 * ancrage), posée en CSS sur `[data-building-icon]`.
 */

/** Un glyphe de bâtiment, décoratif : le nom écrit à côté porte le texte. */
export function buildingIcon(type: BuildingType): HTMLSpanElement {
  const icon = document.createElement("span");
  icon.className = "nova-glyph";
  icon.dataset.buildingIcon = type;
  icon.setAttribute("aria-hidden", "true");
  return icon;
}
