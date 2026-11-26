import {
  BUILDING_DEFINITIONS,
  maxResidenceLevel,
  residenceLevelDefinition,
  type ResidenceLevelDefinition,
} from "@/content/buildings.js";
import { isActive, type Building } from "./building.js";
import { compareCellsWithId } from "@/domain/shared/cells.js";
import { deductStone, deductTools } from "@/domain/resource/resource.js";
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
/**
 * Material upkeep of the top rung (Step112, owner decision 2026-11-26: "l'entretien
 * niveau 3 doit être plus conséquent au niveau des matériaux").
 *
 * A level-3 house is fitted with workshop tools, so it wears: every
 * `RESIDENCE_UPKEEP_INTERVAL_TICKS` it owes stone and a tool. The bill rides the
 * same global clock as the D7 tool bill (`tick % interval`), so it needs **zero
 * new state** — a save carries nothing but the stock, exactly like the
 * workplace bill, and nothing has to be migrated.
 *
 * Why materials and not money: `residence` is maintenance-exempt in money terms
 * (Step021, housing is infrastructure). Charging it money would reopen a
 * calibration measured four times; charging it stone and tools prices the rung
 * with the two goods the rung itself is built from, so going high competes with
 * going wide for the same piles.
 *
 * Order matters on the tick the two bills land together: the workplace bill is
 * settled first (in `stepSimulation`, before production), so a colony short of
 * tools rests a workplace the tick the houses are paid — work before comfort,
 * the same priority the water crisis phase states. A house that cannot pay is
 * served what is left (deduct clamps at zero) and is NOT degraded: this law
 * charges materials, it does not add a failure rule. The open question is
 * recorded in docs/roadmap/Step112-material-taxes.md.
 */
export const RESIDENCE_UPKEEP_INTERVAL_TICKS = 20;
export const RESIDENCE_UPKEEP_STONE_PER_HOUSE = 2;
export const RESIDENCE_UPKEEP_TOOLS_PER_HOUSE = 1;

/** Houses that owe the material bill: level 3, operational, not mothballed. */
export function housesOwingUpkeep(state: GameState): Building[] {
  return Object.values(state.buildings)
    .filter((b) => b.type === "residence" && isActive(b) && b.level >= 3)
    .sort(compareCellsWithId);
}

/** What the coming bill costs, over the whole colony (0 on every other tick). */
export function residenceUpkeepDue(state: GameState): { stone: number; tools: number } {
  if (state.tick % RESIDENCE_UPKEEP_INTERVAL_TICKS !== 0) return { stone: 0, tools: 0 };
  const houses = housesOwingUpkeep(state).length;
  return {
    stone: houses * RESIDENCE_UPKEEP_STONE_PER_HOUSE,
    tools: houses * RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  };
}

/**
 * Tick phase: charge the material bill. Returns how many houses could not be
 * served in full (a shortfall in stone OR tools counts once per house).
 */
export function payResidenceUpkeep(state: GameState): number {
  if (state.tick % RESIDENCE_UPKEEP_INTERVAL_TICKS !== 0) return 0;
  let unpaid = 0;
  const houseCount = housesOwingUpkeep(state).length;
  for (let i = 0; i < houseCount; i++) {
    const stone = deductStone(state.resources, RESIDENCE_UPKEEP_STONE_PER_HOUSE);
    const tools = deductTools(state.resources, RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);
    if (stone < RESIDENCE_UPKEEP_STONE_PER_HOUSE || tools < RESIDENCE_UPKEEP_TOOLS_PER_HOUSE) {
      unpaid += 1;
    }
  }
  return unpaid;
}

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
