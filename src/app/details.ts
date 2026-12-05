import { residenceLevelDefinition, type BuildingType } from "@/content/buildings.js";
import { validateResidenceUpgrade } from "@/domain/building/residence.js";
import type { GameState } from "@/domain/simulation/state.js";

/** Per-type inspection detail (presentation copy, no simulation rules). */

export const BUILDING_DETAIL: Record<BuildingType, string> = {
  residence:
    "Houses 1 colonist as built, up to 3 with stone and tools · each needs 1 food and 1 water/tick",
  // Kept under the copy ratchet's sentence length (30 chars) on purpose: the
  // house for player prose is ui/copy/ (R1), and this line waits for it there.
  // The full story — staffed, 2/tick, a finite ground — is on the board: red
  // berries whose patch thins, and the "insufficient input" activity reason
  // once the ground is empty.
  gatheringHut: "2 food/tick from a ground",
  farm: "+3 food/tick when staffed (tech adds more) · never runs out",
  well: "+2 water/tick when staffed",
  workshop: "+2 commerce/tick when connected (works without workers) · +2/tick while producing planks · 2 Wood → 2 Planks · emits 1 pollution/tick",
  lumberCamp: "+2 Wood/tick from adjacent deposits (staffed)",
  quarry: "+2 Stone/tick from adjacent deposits (staffed; tech adds more) · emits pollution",
  park: "Absorbs 2 pollution/tick, regrows 1 adjacent wood/tick",
  warehouse: "+60 food / +40 water storage (base 180/80) · unstaffed",
  colonyCenter: "+1 Wood/tick · always active · cannot be removed or mothballed",
};

/**
 * The upgrade line for the inspection panel (Step104), or undefined when the
 * command would refuse — the panel never offers a purchase the simulation
 * would not take. The wording states the price; the button next to it is the
 * only thing that spends it.
 */
export function residenceUpgradeLine(state: GameState, buildingId: string): string | undefined {
  const validation = validateResidenceUpgrade(state, buildingId);
  if (!validation.ok) return undefined;
  const { next } = validation;
  const price = [
    next.plankCost > 0 ? `${next.plankCost} planks` : "",
    next.stoneCost > 0 ? `${next.stoneCost} stone` : "",
    next.toolCost > 0 ? `${next.toolCost} tools` : "",
  ]
    .filter((part) => part !== "")
    .join(" + ");
  return `Level ${next.level}: sleeps ${next.housing} (${price})`;
}

/** What a house holds today, for the inspection label. */
export function residenceLevelLine(state: GameState, buildingId: string): string {
  const level = state.buildings[buildingId]?.level ?? 1;
  const housing = residenceLevelDefinition(level)?.housing ?? 1;
  return `level ${level} · ${housing} housing`;
}
