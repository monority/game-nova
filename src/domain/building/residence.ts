import {
  BUILDING_DEFINITIONS,
  maxResidenceLevel,
  residenceLevelDefinition,
  type ResidenceLevelDefinition,
} from "@/content/buildings.js";
import type { Building } from "./building.js";
import type { GameState } from "@/domain/simulation/state.js";

/**
 * The residence ladder (Step104). One law, read by three callers: the command
 * that buys the upgrade, the population phase that counts the slots, and the
 * inspection panel that offers the button. Keeping the query here means the
 * panel can never offer an upgrade the command would refuse.
 */

/** The level after the current one, or undefined at the top of the ladder. */
export function nextResidenceLevel(level: number): ResidenceLevelDefinition | undefined {
  if (level >= maxResidenceLevel()) return undefined;
  return residenceLevelDefinition(level + 1);
}

/**
 * Housing slots a building actually holds. Only residences use the ladder;
 * every other type keeps its catalog capacity (the centre and the park 0).
 */
export function housingOf(building: Building): number {
  const catalogCapacity = BUILDING_DEFINITIONS[building.type].housingCapacity;
  if (building.type !== "residence") return catalogCapacity;
  return residenceLevelDefinition(building.level)?.housing ?? catalogCapacity;
}

export type ResidenceUpgradeValidation =
  | { ok: true; next: ResidenceLevelDefinition }
  | {
      ok: false;
      reason:
        | "unknownBuilding"
        | "notAResidence"
        | "alreadyMaxLevel"
        | "ageTooLow"
        | "insufficientPlanks"
        | "insufficientStone"
        | "insufficientTools";
    };

/**
 * Can this house be upgraded right now? Checks, in the order the player would
 * hit them: the building exists and is a house, the ladder has a rung left, the
 * age allows that rung, and the stores can pay for it exactly.
 */
export function validateResidenceUpgrade(
  state: GameState,
  id: string,
): ResidenceUpgradeValidation {
  const building = state.buildings[id];
  if (!building) return { ok: false, reason: "unknownBuilding" };
  if (building.type !== "residence") return { ok: false, reason: "notAResidence" };
  const next = nextResidenceLevel(building.level);
  if (!next) return { ok: false, reason: "alreadyMaxLevel" };
  if (state.age < next.requiredAge) return { ok: false, reason: "ageTooLow" };
  if (state.resources.planks < next.plankCost) return { ok: false, reason: "insufficientPlanks" };
  if (state.resources.stone < next.stoneCost) return { ok: false, reason: "insufficientStone" };
  if (state.resources.tools < next.toolCost) return { ok: false, reason: "insufficientTools" };
  return { ok: true, next };
}
