/**
 * Resource icons (propriétaire, 2026-12-10 : « des petits icônes de bois et
 * tout, comme tous les jeux »). The drawing itself lives in `src/styles/nova.css`
 * as a masked data-URI, so this module only names the material: the sheet keeps
 * the shapes where the rest of the visuals live, and no vector path sits in
 * TypeScript.
 *
 * A masked span rather than an inline `<svg>`: it inherits `currentColor`
 * through `background-color`, it is one node instead of two, and the same class
 * will dress any later reader (a cost chip, a stock, a tooltip).
 */

export type ResourceKind = "wood" | "stone" | "planks" | "tools" | "food" | "water" | "money";

/** One resource icon; `aria-hidden` because the number beside it is the text. */
export function resourceIcon(kind: ResourceKind): HTMLSpanElement {
  const icon = document.createElement("span");
  icon.className = "nova-icon";
  icon.dataset.icon = kind;
  icon.setAttribute("aria-hidden", "true");
  return icon;
}
