import type { BuildingType } from "@/content/buildings.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { buildingMaterialCost, buildingStoneCost } from "@/content/prices.js";
import {
  BUILDING_DETAIL,
  ageLockedTitle,
  paletteFreeLabel,
  paletteLockLabel,
} from "../copy/buildings.js";
import { resourceIcon, type ResourceKind } from "./icons.js";

/**
 * What a palette button shows (propriétaire, 2026-12-10 : « 3w / 2st » ne se lit
 * pas). The price used to be letters glued to a number — `3w + 2st` — which is
 * a notation, not a screen. A price is now the resource's ICON beside its
 * number, the same icon the player panel uses, so the palette and the stocks
 * speak one language.
 *
 * The age still decides the material (`buildingMaterialCost`), so this module
 * only renders what the catalog already charges.
 */

/** One price part: an icon and a number, or money, which keeps its `$`. */
interface CostPart {
  kind: ResourceKind | null;
  amount: number;
}

/** The price of `type` at `age`, in the order the catalog charges it. */
function costParts(type: BuildingType, age: number): CostPart[] {
  const definition = BUILDING_DEFINITIONS[type];
  const material = buildingMaterialCost(type, age);
  const parts: CostPart[] = [];
  if (material.wood > 0) parts.push({ kind: "wood", amount: material.wood });
  if (material.planks > 0) parts.push({ kind: "planks", amount: material.planks });
  const stone = buildingStoneCost(type, age);
  if (stone > 0) parts.push({ kind: "stone", amount: stone });
  if (definition.moneyCost > 0) parts.push({ kind: null, amount: definition.moneyCost });
  return parts;
}

/**
 * La barre n'est pas un lexique : elle imprime la TÊTE du nom du catalogue
 * (« Centre de colonie » → « Centre », « Camp de bûcherons » → « Camp ») et le
 * nom entier reste dans l'infobulle, dans l'inspecteur et dans les annonces.
 * Mesuré le 2026-12-10 : les noms complets font 1 464 px de boutons pour
 * 1 256 px de barre à 1280 — l'entrepôt sortait de l'écran, puis la ligne
 * passait à deux rangées et recouvrait le panneau de progression.
 */
function shortName(type: BuildingType): string {
  return BUILDING_DEFINITIONS[type].displayName.split(" ")[0] ?? "";
}

function freeChip(): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = "nova-cost";
  chip.textContent = paletteFreeLabel();
  return chip;
}

function costChip(part: CostPart): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = "nova-cost";
  if (part.kind) chip.appendChild(resourceIcon(part.kind));
  const amount = document.createElement("span");
  amount.textContent = part.kind ? String(part.amount) : `${String(part.amount)}$`;
  chip.appendChild(amount);
  return chip;
}

/**
 * Paint one button: name, price chips, and the age lock when it is held back.
 * Repainted only when the age or the lock changes — `refreshStats` runs on
 * every tick and must not rebuild the bar (Tier2).
 */
export function paintPaletteButton(
  button: HTMLButtonElement,
  type: BuildingType,
  age: number,
  lockAge: number | null,
): void {
  const lockKey = lockAge === null ? "none" : String(lockAge);
  const key = `${String(age)}|${lockKey}`;
  if (button.dataset.paint === key && button.firstElementChild !== null) return;
  button.dataset.paint = key;

  const name = document.createElement("span");
  name.className = "nova-btn-name";
  name.textContent = shortName(type);

  const costs = document.createElement("span");
  costs.className = "nova-costs";
  const parts = costParts(type, age);
  // A free building must say so: an empty price row reads as "unknown", not as
  // "free" (the lumber camp is the one entry with no price at all).
  if (parts.length === 0) costs.appendChild(freeChip());
  for (const part of parts) costs.appendChild(costChip(part));

  const children: HTMLElement[] = [name, costs];
  if (lockAge !== null) {
    const lock = document.createElement("span");
    lock.className = "nova-lock";
    lock.textContent = paletteLockLabel(lockAge);
    children.push(lock);
  }
  button.replaceChildren(...children);
  button.title = lockAge === null ? BUILDING_DETAIL[type] : ageLockedTitle(lockAge);
}
