import { residenceLevelDefinition } from "@/content/residence.js";
import type { GameState } from "@/domain/simulation/state.js";
import { residenceLevelText } from "./ui/copy/buildings.js";

/**
 * Per-type inspection detail (presentation copy, no simulation rules). The
 * prose lives in `ui/copy/buildings.ts` (Step163).
 *
 * Step167 P2 removed the upgrade line: a house's level is no longer bought, it
 * follows the age (`writeResidenceLevels`), so the panel has no price to state
 * and no offer to make. The line that remains says what the house holds today.
 */

/** What a house holds today, for the inspection label. */
export function residenceLevelLine(state: GameState, buildingId: string): string {
  const level = state.buildings[buildingId]?.level ?? 1;
  const housing = residenceLevelDefinition(level)?.housing ?? 1;
  return residenceLevelText(level, housing);
}
