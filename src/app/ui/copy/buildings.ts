import type { BuildingType } from "@/content/buildings.js";

/**
 * What a building type means, in the player's words (Step163, out of
 * `app/details.ts`). The rules behind each line are in the domain; this file
 * only says them, so the inspection panel has no prose of its own.
 */

export const BUILDING_DETAIL: Record<BuildingType, string> = {
  residence:
    "Houses 1 colonist as built, up to 3 with stone and tools · each needs 1 food and 1 water/tick",
  // The full story — staffed, 2/tick, a finite ground — is on the board: red
  // berries whose patch thins, and the "insufficient input" activity reason
  // once the ground is empty.
  gatheringHut: "2 food/tick from a ground",
  farm: "+3 food/tick when staffed (tech adds more) · never runs out",
  well: "+3 water/tick when staffed",
  workshop:
    "+2 commerce/tick when connected (works without workers) · +2/tick while producing planks · 2 Wood → 2 Planks · emits 1 pollution/tick",
  lumberCamp: "+2 Wood/tick from adjacent deposits (staffed)",
  quarry: "+2 Stone/tick from adjacent deposits (staffed; tech adds more) · emits pollution",
  park: "Absorbs 2 pollution/tick, regrows 1 adjacent wood/tick",
  warehouse: "+60 food / +40 water storage (base 180/80) · unstaffed",
  colonyCenter: "+1 Wood/tick · always active · cannot be removed or mothballed",
};

/** The palette button: display name and the price parts the age actually charges. */
export function paletteButtonLabel(displayName: string, costs: string[]): string {
  return `${displayName} (${costs.join(" + ")})`;
}

/** A palette entry kept visible but locked behind a later age. */
export function ageLockedLabel(baseLabel: string, requiredAge: number): string {
  return `${baseLabel} — requires Age ${requiredAge}`;
}

export function ageLockedTitle(requiredAge: number): string {
  return `Unlocks in Age ${requiredAge}`;
}

export function residenceUpgradeText(level: number, housing: number, price: string): string {
  return `Level ${level}: sleeps ${housing} (${price})`;
}

export function residenceLevelText(level: number, housing: number): string {
  return `level ${level} · ${housing} housing`;
}
