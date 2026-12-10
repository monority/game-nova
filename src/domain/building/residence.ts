import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import {
  maxResidenceLevel,
  RESIDENCE_STARTING_LEVEL,
  residenceLevelDefinition,
} from "@/content/residence.js";
import { isActive, type Building } from "./building.js";
import { compareCellsWithId } from "@/domain/shared/cells.js";
import { deductPlanks, deductTools } from "@/domain/resource/resource.js";
import type { GameState } from "@/domain/simulation/state.js";

/**
 * The residence ladder (Step104, reworked Step167 P2). One law, read by two
 * callers: the tick that raises every house to its age's rung, and the
 * population phase that counts the beds. The player no longer buys a rung:
 * houses follow the age, which is what the age doors already gate.
 */

/**
 * The rung a house stands at in a given age: one level per age, capped at the
 * top of the ladder. Age 1 → 4 beds, Age 2 → 5, Age 3 → 6 (owner decision D4).
 */
export function residenceLevelForAge(age: number): number {
  return Math.min(Math.max(age, RESIDENCE_STARTING_LEVEL), maxResidenceLevel());
}

/**
 * Tick phase: every house rises to the rung of the current age, and NEVER comes
 * back down. A house is not improved by the player any more, so a reload cannot
 * lose a rung and a colony that crosses an age does not have to rebuild.
 *
 * It runs before the material bills: the tool bill of the top rung
 * (`payResidenceUpkeep`) must charge the level the tick just wrote, not the one
 * the house had yesterday.
 */
export function writeResidenceLevels(state: GameState): void {
  const level = residenceLevelForAge(state.age);
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "residence") continue;
    if (building.level < level) building.level = level;
  }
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

/**
 * Material upkeep of the top rung (Step112, owner decision 2026-11-26: "l'entretien
 * niveau 3 doit être plus conséquent au niveau des matériaux").
 *
 * A level-3 house is fitted with workshop tools, so it wears: every
 * `RESIDENCE_UPKEEP_INTERVAL_TICKS` it owes planks and a tool. The bill rides the
 * same global clock as the D7 tool bill (`tick % interval`), so it needs **zero
 * new state** — a save carries nothing but the stock, exactly like the
 * workplace bill, and nothing has to be migrated.
 *
 * PLANKS, not stone (propriétaire, 2026-12-10 : « pas logique que la pierre
 * soit demandée pour les grandes maisons. Pour les grandes maisons ce sera un
 * matériau plus raffiné »). Stone is masonry: it lines a well, floors a
 * warehouse, frames a workshop — works that stand against the earth and hold
 * water. A house that grows is SAWN and fitted, so the rung it climbs is paid
 * in planks and in tools, the two goods the workshop makes. The ordering is
 * also the economic one: wood is felled, planks are made, tools wear.
 *
 * Why materials and not money: `residence` is maintenance-exempt in money terms
 * (Step021, housing is infrastructure). Charging it money would reopen a
 * calibration measured four times; charging it planks and tools prices the rung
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
/** Sawn timber a fitted house takes at each bill (owner, 2026-12-10). */
export const RESIDENCE_UPKEEP_PLANKS_PER_HOUSE = 2;
export const RESIDENCE_UPKEEP_TOOLS_PER_HOUSE = 1;

/** Houses that owe the material bill: level 3, operational, not mothballed. */
export function housesOwingUpkeep(state: GameState): Building[] {
  return Object.values(state.buildings)
    .filter((b) => b.type === "residence" && isActive(b) && b.level >= 3)
    .sort(compareCellsWithId);
}

/** What the coming bill costs, over the whole colony (0 on every other tick). */
export function residenceUpkeepDue(state: GameState): { planks: number; tools: number } {
  if (state.tick % RESIDENCE_UPKEEP_INTERVAL_TICKS !== 0) return { planks: 0, tools: 0 };
  const houses = housesOwingUpkeep(state).length;
  return {
    planks: houses * RESIDENCE_UPKEEP_PLANKS_PER_HOUSE,
    tools: houses * RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  };
}

/**
 * Tick phase: charge the material bill. Returns how many houses could not be
 * served in full (a shortfall in planks OR tools counts once per house).
 */
export function payResidenceUpkeep(state: GameState): number {
  if (state.tick % RESIDENCE_UPKEEP_INTERVAL_TICKS !== 0) return 0;
  let unpaid = 0;
  const houseCount = housesOwingUpkeep(state).length;
  for (let i = 0; i < houseCount; i++) {
    const planks = deductPlanks(state.resources, RESIDENCE_UPKEEP_PLANKS_PER_HOUSE);
    const tools = deductTools(state.resources, RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);
    if (planks < RESIDENCE_UPKEEP_PLANKS_PER_HOUSE || tools < RESIDENCE_UPKEEP_TOOLS_PER_HOUSE) {
      unpaid += 1;
    }
  }
  return unpaid;
}

