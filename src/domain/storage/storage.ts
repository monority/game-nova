import type { GameState } from "@/domain/simulation/state.js";
import { countActiveOfType } from "@/domain/building/building.js";

/**
 * Storage capacity (Step031): food/water colony stocks are capped by a
 * derived capacity — twice the D2 day-0 stocks as the colony base, plus
 * one day-0 stock per operational warehouse. Derived only, never
 * persisted (same pattern as housingCapacity): no save migration.
 * Money stays an uncapped accounted treasury.
 *
 * Tier1: the base and per-warehouse amounts derive from the day-0 stocks
 * (`content/openings.ts`) — the documented "twice the day-0 stock" / "one
 * day-0 stock per warehouse" rules now share one source of truth.
 */

/**
 * Base granary: THREE day-0 stocks, not two (Step070). The reserve doctrine
 * aims at five ticks of consumption, and one farm moves the steady stock by
 * `yield × (1 - r) / r` — 65 units at the shipped yield. A granary of two
 * stocks (120) has 120 − target of room for that step at pop 16 and none at
 * pop 24, so the doctrine cannot hold its own target and the colony lives on
 * the starvation boundary. Three stocks give the plan one farm-step of headroom
 * above the five-tick target at every population the game reaches.
 */
// Step167-bis (propriétaire, 2026-12-08) : le grenier de base était dimensionné
// sur la colonie D2 offerte (3 × 60 = 180). Le village du joueur démarre avec
// 1 200 nourriture et 800 eau : sans cette hausse, le kit débordait au premier
// tick et la réserve de découverte était détruite par le plafond, pas par le
// jeu. Les entrepôts restent la façon d'aller plus loin, à un rythme utile.
export const BASE_FOOD_CAPACITY = 2400;
const BASE_WATER_CAPACITY = 1600;
const FOOD_PER_WAREHOUSE = 600;
const WATER_PER_WAREHOUSE = 400;

/** Operational warehouses: active flag + operational status (mothball removes). */
function operationalWarehouses(state: GameState): number {
  return countActiveOfType(state.buildings, "warehouse");
}

export function foodCapacity(state: GameState): number {
  return BASE_FOOD_CAPACITY + operationalWarehouses(state) * FOOD_PER_WAREHOUSE;
}

export function waterCapacity(state: GameState): number {
  return BASE_WATER_CAPACITY + operationalWarehouses(state) * WATER_PER_WAREHOUSE;
}

/**
 * Tick-phase clamp: runs after consumption, so only the true surplus is
 * lost — the clamp never eats what colonists would have consumed. Famine
 * semantics unchanged.
 */
export function clampStorage(state: GameState): { foodWasted: number; waterWasted: number } {
  const foodCap = foodCapacity(state);
  const waterCap = waterCapacity(state);
  const foodWasted = Math.max(0, state.resources.food - foodCap);
  const waterWasted = Math.max(0, state.resources.water - waterCap);
  if (foodWasted > 0) state.resources.food = foodCap;
  if (waterWasted > 0) state.resources.water = waterCap;
  return { foodWasted, waterWasted };
}
