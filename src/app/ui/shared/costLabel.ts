import type { BuildingType } from "@/content/buildings.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { buildingMaterialCost, buildingStoneCost } from "@/content/prices.js";
import { roadMoneyCostPerCell } from "@/content/roads.js";
import { BUILDING_DETAIL, paletteFreeLabel } from "../copy/buildings.js";
import { CONTROLS_COPY } from "../copy/controls.js";
import { buildingIcon } from "./buildingIcons.js";
import type { PaletteLock } from "./paletteLock.js";
import { resourceIcon, type ResourceKind } from "./icons.js";

/**
 * Une carte de la palette (propriétaire, 2026-12-10 : « des petits icônes de
 * bois et tout, comme tous les jeux »). La carte nomme le bâtiment par son
 * dessin ET par son nom entier, puis son prix en icônes : une bûche et un 3,
 * jamais « 3w ». Le nom court de la Step177 disparaît — il était la réponse à
 * un manque de place que la colonne d'outils et les cartes résolvent.
 *
 * Le prix reste celui du catalogue, lu par âge (`buildingMaterialCost`), donc
 * ce que la carte affiche est exactement ce que la commande débitera.
 */

/** Ce qu'un joueur possède, réduit aux quatre monnaies de la palette. */
export interface PaletteStock {
  wood: number;
  planks: number;
  stone: number;
  money: number;
}

interface CostPart {
  kind: ResourceKind | null;
  amount: number;
}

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

/** Tous les matériaux du prix sont-ils en stock ? La carte ne désactive rien. */
function affordable(parts: CostPart[], stock: PaletteStock | null): boolean {
  if (stock === null) return true;
  for (const part of parts) {
    if (part.kind === "wood" && stock.wood < part.amount) return false;
    if (part.kind === "planks" && stock.planks < part.amount) return false;
    if (part.kind === "stone" && stock.stone < part.amount) return false;
    if (part.kind === null && stock.money < part.amount) return false;
  }
  return true;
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

function freeChip(): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = "nova-cost nova-cost--free";
  chip.textContent = paletteFreeLabel();
  return chip;
}

/** Le verrou affiché sur la carte : un âge, ou le nom de la techno (Step179). */
function lockChip(label: string): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = "nova-lock";
  const icon = document.createElement("span");
  icon.className = "nova-lock-icon";
  icon.setAttribute("aria-hidden", "true");
  chip.append(icon, document.createTextNode(label));
  return chip;
}

/**
 * La carte « Route » (2026-12-11) : la route quitte la rangée des outils pour
 * la palette, donc elle parle le même langage — un glyphe, un nom, un prix.
 * Le prix est celui que `roadMoneyCostPerCell` fera payer : gratuit aux âges 1
 * et 2, tarifé à la case ensuite. Même mémoïsation que les bâtiments.
 */
export function paintRoadButton(button: HTMLButtonElement, age: number): void {
  const key = `road|${String(age)}`;
  if (button.dataset.paint === key && button.firstElementChild !== null) return;
  button.dataset.paint = key;

  const glyph = document.createElement("span");
  glyph.className = "nova-glyph";
  glyph.dataset.roadIcon = "true";
  glyph.setAttribute("aria-hidden", "true");

  const body = document.createElement("span");
  body.className = "nova-card-text";
  const name = document.createElement("span");
  name.className = "nova-btn-name";
  name.textContent = CONTROLS_COPY.roadName;

  const foot = document.createElement("span");
  foot.className = "nova-card-foot";
  const costs = document.createElement("span");
  costs.className = "nova-costs";
  const perCell = roadMoneyCostPerCell({ age });
  if (perCell > 0) costs.appendChild(costChip({ kind: null, amount: perCell }));
  else costs.appendChild(freeChip());
  foot.appendChild(costs);

  body.append(name, foot);
  button.replaceChildren(glyph, body);
  button.title =
    perCell > 0 ? CONTROLS_COPY.roadTitlePriced(perCell) : CONTROLS_COPY.roadTitleFree;
}

/**
 * Peint une carte : glyphe, nom entier, prix et verrou. La mémoïsation porte
 * sur `âge | verrou | abordable` : un tick qui ne change aucune de ces trois
 * choses ne touche pas au DOM (Tier2).
 */
export function paintPaletteButton(
  button: HTMLButtonElement,
  type: BuildingType,
  age: number,
  lock: PaletteLock | null,
  stock: PaletteStock | null = null,
): void {
  const parts = costParts(type, age);
  const canPay = lock === null && affordable(parts, stock);
  // Le libellé du verrou fait partie de la clé : une carte qui passe de
  // « Âge 2 » à « Maçonnerie » doit se repeindre, même à stock égal.
  const lockKey = lock === null ? "unlocked" : `locked-${lock.label}`;
  const key = [String(age), lockKey, canPay ? "pay" : "short"].join("|");
  if (button.dataset.paint === key && button.firstElementChild !== null) return;
  button.dataset.paint = key;

  const glyph = buildingIcon(type);
  const body = document.createElement("span");
  body.className = "nova-card-text";

  const name = document.createElement("span");
  name.className = "nova-btn-name";
  name.textContent = BUILDING_DEFINITIONS[type].displayName;

  const foot = document.createElement("span");
  foot.className = "nova-card-foot";
  const costs = document.createElement("span");
  costs.className = "nova-costs";
  if (parts.length === 0) costs.appendChild(freeChip());
  for (const part of parts) costs.appendChild(costChip(part));
  if (!canPay && lock === null) costs.dataset.short = "true";
  foot.appendChild(costs);
  if (lock !== null) foot.appendChild(lockChip(lock.label));

  body.append(name, foot);
  button.replaceChildren(glyph, body);
  button.title = lock === null ? BUILDING_DETAIL[type] : lock.title;
}
