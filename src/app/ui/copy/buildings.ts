import type { BuildingType } from "@/content/buildings.js";
import {
  BASE_FOOD_CAPACITY,
  BASE_WATER_CAPACITY,
  FOOD_PER_WAREHOUSE,
  WATER_PER_WAREHOUSE,
} from "@/domain/storage/storage.js";

/**
 * What a building type means, in the player's words (Step163, out of
 * `app/details.ts`). The rules behind each line are in the domain; this file
 * only says them, so the inspection panel has no prose of its own.
 */

export const BUILDING_DETAIL: Record<BuildingType, string> = {
  residence:
    "4 lits en âge 1, 5 en âge 2, 6 en âge 3 · 1 nourriture et 1 eau/tick par habitant",
  // The full story — staffed, 8/tick (Step167-ter), a finite ground — is on
  // the board: red berries whose patch thins, and the "insufficient input"
  // activity reason once the ground is empty.
  gatheringHut:
    "8 nourriture/tick depuis les terrains à portée (ils s'épuisent, puis repoussent)",
  farm: "+12 nourriture/tick avec un ouvrier (la technologie ajoute) · ne s'épuise jamais",
  well: "+10 eau/tick avec un ouvrier",
  workshop:
    "+2 commerce/tick s'il est relié (fonctionne sans ouvriers) · +2/tick en produisant des planches · 2 bois → 2 planches · émet 1 pollution/tick",
  lumberCamp: "+2 bois/tick depuis les gisements à portée (avec un ouvrier)",
  quarry:
    "+2 pierre/tick depuis les gisements adjacents (avec un ouvrier ; la technologie ajoute) · émet de la pollution",
  park: "Absorbe 2 pollution/tick, régénère 1 bois adjacent/tick",
  // Step170 : les nombres sont LUS, jamais recopiés — ce texte disait encore
  // « base 2 400 / 1 600 » deux lots après le passage à 600 / 600.
  warehouse: `+${String(FOOD_PER_WAREHOUSE)} nourriture / +${String(WATER_PER_WAREHOUSE)} eau de stockage (base ${String(BASE_FOOD_CAPACITY)} / ${String(BASE_WATER_CAPACITY)}) · sans ouvrier`,
  colonyCenter: "+1 bois/tick · toujours actif · ne peut être retiré ni mis au repos",
};

/**
 * The price in words, for the cursor preview (Step164). The palette keeps its
 * compact `3w / 3pl` form; under the pointer a player reads what they are
 * about to spend, in the same words as the rest of the screen.
 */
export function buildingPriceLabel(input: {
  money: number;
  wood: number;
  planks: number;
  stone: number;
}): string {
  const parts = [
    input.money > 0 ? `${input.money} argent` : "",
    input.wood > 0 ? `${input.wood} bois` : "",
    input.planks > 0 ? `${input.planks} planche${input.planks > 1 ? "s" : ""}` : "",
    input.stone > 0 ? `${input.stone} pierre` : "",
  ].filter((part) => part !== "");
  return parts.length > 0 ? parts.join(" + ") : "gratuit";
}

/**
 * What a gathering hut would work from where the pointer stands
 * (Step167-quater). The reach used to be invisible: the player placed a hut,
 * saw 0/tick, and learned the rule from the inspector's refusal.
 */
export function gatheringReachLine(grounds: number, units: number, reach: number): string {
  if (grounds === 0) return `aucun terrain à ${reach} cases`;
  const label = grounds > 1 ? `${grounds} terrains` : "1 terrain";
  return `${label} à portée · ${units} nourriture`;
}

/**
 * What a lumber camp would work from where the pointer stands
 * (Step167-sexies). Same promise as the hut's line: the cells it drains are on
 * the board before the click, not discovered after.
 */
export function woodReachLine(grounds: number, units: number, reach: number): string {
  if (grounds === 0) {
    return `aucun gisement à ${reach} case${reach > 1 ? "s" : ""}`;
  }
  const label = grounds > 1 ? `${grounds} gisements` : "1 gisement";
  return `${label} à portée · ${units} bois`;
}

/** The hut's inspector line: what it pays per tick, and what it can walk to. */
export function detailWithGroundLine(detail: string, ground: string): string {
  return `${detail} · ${ground}`;
}

/**
 * What the pointer says while a building is selected: name, price, and the
 * reason when the cell refuses. The click is no longer the first time the
 * player learns either.
 */
export function placementPreviewLine(
  displayName: string,
  price: string,
  refusal: string | null,
): string {
  return refusal === null
    ? `${displayName} · ${price}`
    : `${displayName} · ${price} — ${refusal}`;
}

/** The palette button: display name and the price parts the age actually charges. */
export function paletteButtonLabel(displayName: string, costs: string[]): string {
  return `${displayName} (${costs.join(" + ")})`;
}

/** A palette entry kept visible but locked behind a later age. */
export function ageLockedLabel(baseLabel: string, requiredAge: number): string {
  return `${baseLabel} — nécessite l'âge ${requiredAge}`;
}

export function ageLockedTitle(requiredAge: number): string {
  return `Débloqué à l'âge ${requiredAge}`;
}

export function residenceLevelText(level: number, housing: number): string {
  return `niveau ${level} · ${housing} couchages`;
}
