import type { BuildingType } from "@/content/buildings.js";

/**
 * What a building type means, in the player's words (Step163, out of
 * `app/details.ts`). The rules behind each line are in the domain; this file
 * only says them, so the inspection panel has no prose of its own.
 */

export const BUILDING_DETAIL: Record<BuildingType, string> = {
  residence:
    "Loge 1 colon à la construction, jusqu'à 3 avec pierre et outils · 1 nourriture et 1 eau/tick chacun",
  // The full story — staffed, 2/tick, a finite ground — is on the board: red
  // berries whose patch thins, and the "insufficient input" activity reason
  // once the ground is empty.
  gatheringHut: "2 nourriture/tick depuis un gisement",
  farm: "+3 nourriture/tick avec un ouvrier (la technologie ajoute) · ne s'épuise jamais",
  well: "+3 eau/tick avec un ouvrier",
  workshop:
    "+2 commerce/tick s'il est relié (fonctionne sans ouvriers) · +2/tick en produisant des planches · 2 bois → 2 planches · émet 1 pollution/tick",
  lumberCamp: "+2 bois/tick depuis les gisements adjacents (avec un ouvrier)",
  quarry:
    "+2 pierre/tick depuis les gisements adjacents (avec un ouvrier ; la technologie ajoute) · émet de la pollution",
  park: "Absorbe 2 pollution/tick, régénère 1 bois adjacent/tick",
  warehouse: "+60 nourriture / +40 eau de stockage (base 180/80) · sans ouvrier",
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

export function residenceUpgradeText(level: number, housing: number, price: string): string {
  return `Niveau ${level} : ${housing} couchages (${price})`;
}

export function residenceLevelText(level: number, housing: number): string {
  return `niveau ${level} · ${housing} couchages`;
}
