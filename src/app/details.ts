import { residenceLevelDefinition } from "@/content/buildings.js";
import { validateResidenceUpgrade } from "@/domain/building/residence.js";
import type { GameState } from "@/domain/simulation/state.js";
import { residenceLevelText, residenceUpgradeText } from "./ui/copy/buildings.js";

/**
 * Per-type inspection detail (presentation copy, no simulation rules). The
 * prose lives in `ui/copy/buildings.ts` (Step163); what remains here is the
 * price the panel reads from the command's own validation.
 */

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
  return residenceUpgradeText(next.level, next.housing, price);
}

/** What a house holds today, for the inspection label. */
export function residenceLevelLine(state: GameState, buildingId: string): string {
  const level = state.buildings[buildingId]?.level ?? 1;
  const housing = residenceLevelDefinition(level)?.housing ?? 1;
  return residenceLevelText(level, housing);
}
