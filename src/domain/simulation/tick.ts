import type { GameState } from "./state.js";
import { produceFood, produceWater, consumeFood, consumeWater } from "@/domain/production/production.js";
import { assignJobs, type IndustryAllocationPolicy } from "@/domain/jobs/jobs.js";
import { updateEnvironment } from "@/domain/environment/environment.js";
import { produceStone, produceWood } from "@/domain/production/extraction.js";
import { produceGatheredFood, regrowFoodGrounds } from "@/domain/production/gathering.js";
import { producePlanks } from "@/domain/production/transformation.js";
import { clampStorage } from "@/domain/storage/storage.js";
import { applyFoodSpoilage } from "@/domain/storage/spoilage.js";
import { burnHeatingWood, deliverWood } from "@/domain/building/heating.js";
import { advanceColony, settleMoney, settleWorkplaces, type Harvest } from "./tick.phases.js";

/**
 * What the LAST tick actually moved (Step067). A reading of the transition
 * that produced the current stocks — never persisted and never authoritative:
 * `state` stays the only source of truth (same pattern as the money
 * projections in economy.ts). Callers that need per-tick measurements (stats
 * panel, benches) pass a mutable record in; the tick overwrites it.
 */
export interface TickFlows {
  /** Food added by production this tick (harvest events excluded). */
  foodProduced: number;
  /** Food actually eaten this tick (the served amount, not the need). */
  foodConsumed: number;
  /** Food lost to conservation this tick (whole units; the fraction is carried). */
  foodSpoiled: number;
  /** Food destroyed by the storage cap at the end of the tick. */
  foodWasted: number;
  /** Water destroyed by the storage cap at the end of the tick. */
  waterWasted: number;
  /** Wood really taken out of the deposits this tick (W1-C1, 2026-11-20).
   *  Read as the deposits' remaining delta across phase 3 — the flow itself,
   *  never a re-derivation from stocks. */
  woodProduced: number;
  /** Step173 : wood taken by the houses' fires this tick, before the workshops. */
  woodBurned: number;
  /** Step176 : wood moved from the pile into the houses' chests this tick. */
  woodDelivered: number;
  /** Wood really consumed by the workshops this tick (phase 4 delta). */
  woodConsumed: number;
  /** Planks really produced this tick (what producePlanks returned). */
  planksProduced: number;
  /** Tools really added this tick (phase 4 stock delta). D7: the workshops
   *  fill the tool reserve before they make planks, so this is the quantity
   *  that decides whether the next bill can be paid — read as a delta, never
   *  re-derived from the recipe. */
  toolsProduced: number;
}

export function emptyTickFlows(): TickFlows {
  return {
    foodProduced: 0,
    foodConsumed: 0,
    foodSpoiled: 0,
    foodWasted: 0,
    waterWasted: 0,
    woodProduced: 0,
    woodBurned: 0,
    woodDelivered: 0,
    woodConsumed: 0,
    planksProduced: 0,
    toolsProduced: 0,
  };
}

/** Bois encore dans le sol — sert uniquement à mesurer le flux de la phase 3
 *  quand l'appelant demande des flux (W1-C1). Lecture pure, aucun effet. */
function totalWoodRemaining(state: GameState): number {
  let total = 0;
  for (const deposit of Object.values(state.woodDeposits)) total += deposit.remaining;
  return total;
}

/**
 * Fixed deterministic simulation tick (ADR-002).
 * Phase order is part of the determinism contract; extend the list as
 * systems land. Rendering never calls into this module (ADR-001).
 *
 * Current pipeline (mirrors the validated phase order):
 *   1. advanceConstruction
 *   2. produceFood (farms + hearth) / produceGatheredFood (Step152: the huts
 *      drain their ground) / produceWater (previous tick's staffing)
 *   3. produceWood / produceStone (extraction from finite deposits), then
 *      regrowFoodGrounds (the land regrows, at half speed in the lean season)
 *   3b. deliverWood then burnHeatingWood (Step176: the carriers fill the
 *      houses' chests, then each house burns from ITS OWN chest — after the
 *      cut and BEFORE the workshops, survival before industry. The wood moved
 *      is `flows.woodDelivered`, the wood burned `flows.woodBurned`)
 *   4. producePlanks (Workshop transformation, 2 wood → 2 planks)
 *   5a. applyFoodSpoilage (Step067: proportional conservation loss, runs
 *       AFTER production and BEFORE consumption so colonists eat what
 *       survived the granary instead of what was just harvested)
 *   5b. consumeFood (partial feeding) / consumeWater
 *   6. clampStorage (Step031: food/water capped, true surplus lost —
 *       runs after consumption so the clamp never eats what colonists
 *       would have consumed this tick)
 *   7. updatePopulation (gradual starvation + admission) then the hydric gauge
 *       and applyWaterDepartures (Step079: departures read the gauge the tick
 *       just wrote, and the next phase staffs with the smaller colony)
 *   8. updateEnvironment (pollution flows + park wood regrowth). Runs
 *       BEFORE assignJobs, so the flows of a tick settle before the next
 *       staffing set is chosen. Emission is NOT gated on staffing (Step083,
 *       superseding Step064): an idle connected workshop still earns its
 *       2/tick floor, and what trades costs the air
 *   9. assignJobs (next tick's staffing)
 *   10. collectRevenue → payMaintenance → payWaterEmergency → payCrowding (money
 *       model, same-tick inflow; commerce comes only from staffed workshops,
 *       Step065; the emergency water bill is paid before the people's crowding
 *       charge — survival before comfort, Step079)
 *   11. resolveEvents (Step047: expire + seeded draws; canonical phase 12
 *       of 05-SIMULATION §3 — active events feed the NEXT tick's
 *       production/commerce phases, same timing contract as staffing)
 */

/**
 * Phases 1–6 (Step163, out of `stepSimulation`): produce, spoil, feed, drink,
 * clamp. Every number it reports is a stock delta the phases really moved, so
 * the second half and the flow record read measurements, never a re-derivation.
 * `flows` is only READ here, to know whether the wood deltas are worth taking.
 */
function runHarvest(state: GameState, flows?: TickFlows): Harvest {
  const foodBeforeHarvest = state.resources.food;
  produceFood(state);
  // Step152: the gathered half, on its own phase so it pays its ground. Placed
  // inside the food measurement window: the flow reads the whole harvest, never
  // farms alone.
  produceGatheredFood(state);
  const foodProduced = state.resources.food - foodBeforeHarvest;
  produceWater(state);
  const depositsBeforeExtraction = flows ? totalWoodRemaining(state) : 0;
  produceWood(state);
  produceStone(state);
  // The land's clock: growth in the growing seasons, rot in the lean one.
  regrowFoodGrounds(state);
  const woodProduced = flows ? depositsBeforeExtraction - totalWoodRemaining(state) : 0;
  // Step176 : les porteurs rentrent le bois dans les coffres, PUIS chaque
  // maison brûle dans le sien (`heating.ts` porte la loi et ses raisons).
  const delivery = deliverWood(state);
  const heating = burnHeatingWood(state);
  const woodBeforeTransformation = state.resources.wood;
  const toolsBeforeTransformation = state.resources.tools;
  const planksProduced = producePlanks(state);
  const toolsProduced = state.resources.tools - toolsBeforeTransformation;
  const woodConsumed = flows ? woodBeforeTransformation - state.resources.wood : 0;

  const foodSpoiled = applyFoodSpoilage(state);

  const foodBeforeConsumption = state.resources.food;
  const fedColonists = consumeFood(state);
  const foodConsumed = foodBeforeConsumption - state.resources.food;
  // Step077: the served count is the coverage numerator — the growth gate
  // reads it, and so does the pressure gauge (Step078). The need is captured
  // before admission: an admitted colonist drinks from the NEXT tick.
  const waterNeed = state.population;
  const waterServed = consumeWater(state);
  // Step079: the bill's basis is this tick's own shortfall, captured on the
  // gauge's basis (pre-admission). A colonist admitted this tick drinks next
  // tick, so charging for it here would bill a shortage nobody suffered.
  const waterUnserved = Math.max(0, waterNeed - waterServed);

  const clamp = clampStorage(state);

  return {
    foodProduced,
    foodConsumed,
    foodSpoiled,
    woodProduced,
    woodBurned: heating.burned,
    woodDelivered: delivery.delivered,
    woodConsumed,
    planksProduced,
    toolsProduced,
    fedColonists,
    waterServed,
    waterNeed,
    waterUnserved,
    foodWasted: clamp.foodWasted,
    waterWasted: clamp.waterWasted,
  };
}

export function stepSimulation(
  state: GameState,
  flows?: TickFlows,
  policy: IndustryAllocationPolicy = "conditional-wood",
): GameState {
  state.tick += 1;
  settleWorkplaces(state);
  const harvest = runHarvest(state, flows);
  advanceColony(state, harvest);
  updateEnvironment(state);
  assignJobs(state, policy);
  settleMoney(state, harvest);

  if (flows) {
    // Measured as stock deltas: the reported numbers are the quantities the
    // phases really moved, never a re-derivation that could drift from them.
    flows.foodProduced = harvest.foodProduced;
    flows.foodConsumed = harvest.foodConsumed;
    flows.foodSpoiled = harvest.foodSpoiled;
    flows.foodWasted = harvest.foodWasted;
    flows.waterWasted = harvest.waterWasted;
    flows.woodProduced = harvest.woodProduced;
    flows.woodBurned = harvest.woodBurned;
    flows.woodDelivered = harvest.woodDelivered;
    flows.woodConsumed = harvest.woodConsumed;
    flows.planksProduced = harvest.planksProduced;
    flows.toolsProduced = harvest.toolsProduced;
  }

  return state;
}

export function stepTicks(
  state: GameState,
  count: number,
  flows?: TickFlows,
  policy: IndustryAllocationPolicy = "conditional-wood",
): GameState {
  for (let i = 0; i < count; i++) {
    stepSimulation(state, flows, policy);
  }
  return state;
}
