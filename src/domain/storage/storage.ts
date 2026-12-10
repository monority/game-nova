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
// Step169 (propriétaire, 2026-12-09) : un espace de stockage de l'âge de pierre,
// pas un silo. La règle qui donne le chiffre est la SAISON : une réserve de base
// tient exactement une saison (30 ticks) à la population que la porte de l'âge 1
// demande (20 bouches), soit 20 × 30 = 600 nourritures — et autant d'eau, pour
// que les deux se lisent pareil.
//
// Ce que ça change, et pourquoi c'est juste : 2 400 nourritures, c'était 100
// ticks pour 24 habitants, trois hivers d'avance — la saison ne pouvait jamais
// se voir, et l'entrepôt ne servait à rien. À 600, l'été remplit le grenier,
// l'hiver le vide, et le débordement se perd : le joueur découvre qu'une réserve
// ne s'empile pas indéfiniment, et l'entrepôt (+600) devient la première
// réponse à ce plafond.
//
// Le kit de départ (60/60) fait 10 % de cette réserve : il ne déborde pas, et il
// ne la remplit pas non plus.
// Step170 : les valeurs de référence de la difficulté `standard`. Elles ne sont
// plus lues par la simulation (qui lit `state.rules.storage`), seulement
// composées dans `content/difficulties.ts` — une seule définition, un seul
// chiffre, et c'est cette table qui reste la référence citée par les tests.
export const BASE_FOOD_CAPACITY = 600;
export const BASE_WATER_CAPACITY = 600;
export const FOOD_PER_WAREHOUSE = 600;
export const WATER_PER_WAREHOUSE = 400;

/** Operational warehouses: active flag + operational status (mothball removes). */
function operationalWarehouses(state: GameState): number {
  return countActiveOfType(state.buildings, "warehouse");
}

export function foodCapacity(state: GameState): number {
  const rules = state.rules.storage;
  return rules.foodBaseCapacity + operationalWarehouses(state) * rules.foodPerWarehouse;
}

export function waterCapacity(state: GameState): number {
  const rules = state.rules.storage;
  return rules.waterBaseCapacity + operationalWarehouses(state) * rules.waterPerWarehouse;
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
