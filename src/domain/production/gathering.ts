import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { isActive } from "@/domain/building/building.js";
import { isRestingForTools } from "@/domain/building/tools.js";
import { cellKey, compareCellCoords, orthogonalNeighbors } from "@/domain/shared/cells.js";
import { addFood } from "@/domain/resource/resource.js";
import { extractFromSources } from "@/domain/world/deposits.js";
import { isLeanSeason } from "@/domain/season/season.js";
import {
  FOOD_GROUND_REGROWTH_TICKS,
  FOOD_GROUND_WINTER_REGROWTH_TICKS,
} from "@/content/gathering.js";

/**
 * Gathering (Step152, owner 2026-12-04). The Stone Age's food, on the law the
 * board already used for wood: a staffed post next to a FINITE deposit, a fixed
 * yield per tick, and a countdown.
 *
 * One colonist gathers 2 food/tick against a farm's 3 — the owner's call, and
 * the whole point of the age: a farm is strictly better per hand and never runs
 * out, so it is the thing the band wants, and gathering is what it does until it
 * can want it. No logistics scaling here (farms and wells are exempt for the
 * same reason): a subsistence post is judged by its ground, not by its road.
 */
export const FOOD_PER_GATHERING_HUT_PER_TICK = 2;

/**
 * The huts that really bring something back this tick: operational, awake,
 * staffed, and not resting for a tool. One predicate for the phase, the
 * forecast and the panel, so no surface can name a different set of workers.
 * Huts never rest in the lean season (only the fields do) — the ground is what
 * gives out, and that is the depletion countdown, not a calendar.
 */
function workingHuts(state: GameState): Building[] {
  const huts: Building[] = [];
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "gatheringHut" || !isActive(building) || !building.staffed) continue;
    if (isRestingForTools(state, building)) continue;
    huts.push(building);
  }
  return huts;
}

/** How many huts are feeding the colony this tick (the stats panel's reading). */
export function workingGatheringHuts(state: GameState): number {
  return workingHuts(state).length;
}

/** Units still lying on the four cells around a hut. */
export function groundInReach(state: GameState, building: Building): number {
  let adjacent = 0;
  for (const neighbour of orthogonalNeighbors(building.x, building.y)) {
    adjacent += state.foodDeposits[cellKey(neighbour.x, neighbour.y)]?.remaining ?? 0;
  }
  return adjacent;
}

/**
 * What the huts will bring in on the coming tick (PURE): the nominal yield,
 * capped by the ground each one reaches. This is the number every forecast
 * reads — the food panel, the granary countdown, the reserve doctrine — so a
 * projection can never promise berries the ground no longer holds.
 */
export function gatheringYieldForTick(state: GameState): number {
  let produced = 0;
  for (const hut of workingHuts(state)) {
    produced += Math.min(FOOD_PER_GATHERING_HUT_PER_TICK, groundInReach(state, hut));
  }
  return produced;
}

/**
 * Tick phase: the staffed huts take from their grounds and the food lands in
 * the granary. Returns what was actually gathered (never more than the grounds
 * hold) — the same "no ex-nihilo" contract as wood extraction.
 */
export function produceGatheredFood(state: GameState): number {
  const sources = workingHuts(state)
    .map((hut) => ({ x: hut.x, y: hut.y, share: FOOD_PER_GATHERING_HUT_PER_TICK }))
    .sort(compareCellCoords);
  const taken = extractFromSources(state.foodDeposits, sources);
  addFood(state.resources, taken);
  return taken;
}

/**
 * The land's own clock. Every ground cell below its ceiling gains one unit on
 * the regrowth beat — slow enough that no band can grow on it, fast enough that
 * an abandoned ground feeds a smaller band later instead of staying sterile
 * forever (owner: « les coins épuisés se renouvellent au fil du temps »).
 *
 * The lean season changes the BEAT, not the ground (owner 2026-12-04): the same
 * bushes stay, they simply germinate twice as slowly
 * (`FOOD_GROUND_WINTER_REGROWTH_TICKS`), which is what "le sol devient moins
 * fertile" costs in the model. Nothing is ever removed from a patch by the
 * weather — the harvest's winter loss is the granary surcharge, not the bush.
 */
export function regrowFoodGrounds(state: GameState): number {
  const interval = isLeanSeason(state.tick)
    ? FOOD_GROUND_WINTER_REGROWTH_TICKS
    : FOOD_GROUND_REGROWTH_TICKS;
  if (state.tick % interval !== 0) return 0;
  let grown = 0;
  for (const deposit of Object.values(state.foodDeposits)) {
    if (deposit.remaining >= deposit.capacity) continue;
    deposit.remaining += 1;
    grown += 1;
  }
  return grown;
}
