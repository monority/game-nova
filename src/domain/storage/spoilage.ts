import type { GameState } from "@/domain/simulation/state.js";
import {
  FOOD_SPOILAGE_RATE_PER_TICK,
  LEAN_SEASON_SPOILAGE_SURCHARGE,
} from "@/content/conservation.js";
import { isLeanSeason } from "@/domain/season/season.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  foodProductionForTick,
} from "@/domain/production/production.js";
import { foodCapacity } from "@/domain/storage/storage.js";

/**
 * Food conservation (Step067): proportional storage loss, applied every tick
 * to the whole granary (docs/roadmap/Step056-food-preservation-design.md §8).
 * It is NOT an expiry model: no unit is aged, nothing is FIFO — the stock is
 * degraded as an aggregate, the newly harvested food included.
 *
 * The stock is an integer, so the fractional part of a loss cannot be
 * removed. It is carried in `state.foodSpoilCarry` (persisted, save v19) and
 * added to the next tick's loss. Rounding the fraction away instead would
 * create a hidden threshold — at 3% a stock below 34 units would never spoil.
 *
 * Returns whole units only, never more than the stock itself.
 */
/**
 * The lean-season rate (Step152, made truthful in Step153). Kept as its own
 * function because the season forecast must quote the winter rate while the
 * colony is still in autumn — `foodSpoilageRate(tick)` would answer with the
 * current season.
 */
export function leanSeasonSpoilageRate(): number {
  return FOOD_SPOILAGE_RATE_PER_TICK + LEAN_SEASON_SPOILAGE_SURCHARGE;
}

/**
 * The rate the tick really applies (Step152): the base rate, plus the lean
 * season's surcharge — the weather takes its share of the harvest, which is
 * what the owner asked for in winter (« les fruits se détériorent plus vite à
 * cause du temps »). A surcharge on the ONE conservation law, never a second
 * per-source rate: the granary is one stock.
 *
 * Step153: single source for the TICK and for every FORECAST. The audit found
 * the tick charging 5% while the reserve doctrine, the lean-season outlook
 * and the cockpit alert all quoted 3% — the player was told a granary was
 * funded while winter was eating it. Anything that quotes a rate now calls
 * this function (or `leanSeasonSpoilageRate` for the season ahead).
 */
export function foodSpoilageRate(tick: number): number {
  return isLeanSeason(tick) ? leanSeasonSpoilageRate() : FOOD_SPOILAGE_RATE_PER_TICK;
}

export function spoilFood(
  stock: number,
  carry: number,
  rate: number = FOOD_SPOILAGE_RATE_PER_TICK,
): { spoiled: number; carry: number } {
  const loss = Math.max(0, stock) * rate + carry;
  const whole = Math.max(0, Math.floor(loss));
  return { spoiled: Math.min(whole, Math.max(0, stock)), carry: loss - whole };
}

/**
 * Stock the colony settles at when it produces `production` for `population`:
 * the fixed point of `S' = (S + P)(1 - r) - C`. A NEGATIVE value is a granary
 * that drains to zero, whatever it currently holds — the emptying test used by
 * `foodTicksRemaining` and the reserve doctrine alike (one law, one home).
 */
export function foodEquilibriumStock(
  population: number,
  production: number,
  rate: number = FOOD_SPOILAGE_RATE_PER_TICK,
): number {
  return (production * (1 - rate) - population * FOOD_PER_COLONIST_PER_TICK) / rate;
}

/**
 * A granary is kept by its inhabitants (Step101, owner decision 2026-11-24).
 * The empty opening grants 60 food and no inhabitants: food that nobody is
 * carrying neither degrades (conservation) nor counts as lost when it does not
 * fit (storage cap) — in both cases the stock never falls, so nothing of the
 * colony's has gone. Population drops back to 0 only by removing every
 * residence, and the rule reads symmetrically there.
 */
export function hasKeepers(state: GameState): boolean {
  return state.population > 0;
}

/**
 * Conservation needs a colony to conserve (Step101). The law used to charge
 * 3%/tick from tick 0, so the player met a drain before meeting a colonist, and
 * the food they were counting on for the first residence was already gone. The
 * rate now applies only while the granary has keepers.
 *
 * Nothing is deferred: the carried fraction is left where it is while the
 * colony is empty, so the first arrival does not receive a burst of the loss
 * it missed.
 */
function foodSpoils(state: GameState): boolean {
  return hasKeepers(state);
}

/**
 * Tick phase 5a (Step067): runs AFTER production and BEFORE consumption, so
 * colonists eat what survived conservation instead of what was harvested
 * (same tick ordering as the Step056 recommendation). Returns the units lost.
 * An empty colony loses nothing (Step101, `foodSpoils`).
 */
export function applyFoodSpoilage(state: GameState): number {
  if (!foodSpoils(state)) return 0;
  const { spoiled, carry } = spoilFood(
    state.resources.food,
    state.foodSpoilCarry,
    foodSpoilageRate(state.tick),
  );
  state.resources.food = Math.max(0, state.resources.food - spoiled);
  state.foodSpoilCarry = carry;
  return spoiled;
}

/**
 * Ticks until the granary empties under the law the phase actually applies.
 * Spoilage shrinks with the stock, so the linear stock / (-net) division
 * overstates the countdown; this walks the same law forward instead.
 *
 * A positive fixed point is never crossed: the stock moves towards it and
 * stops there, so the answer is null (no countdown) — proven, not guessed.
 * `production >= consumption` is NOT that condition (Step069 measured: pop 19
 * fed by 19/tick settled at −19, i.e. −0.03·S − 0.57 per tick, and emptied in
 * 46 ticks while this function answered null). Flooring the loss only removes
 * less than the law says, so it cannot empty a stock the law keeps alive.
 */
export function foodTicksRemaining(state: GameState): number | null {
  // An empty colony has no appetite to run out of (Step101): the stock can
  // only fall through conservation, which `foodSpoils` switches off here.
  if (!foodSpoils(state)) return null;
  // Same basis as the projection: the ticks being walked are the ones ahead.
  const production = foodProductionForTick(state, state.tick + 1);
  // The COMING tick's rate: a countdown that ignored the winter surcharge
  // would promise days the granary does not have (Step152).
  const rate = foodSpoilageRate(state.tick + 1);
  if (foodEquilibriumStock(state.population, production, rate) > 0) return null;
  const need = state.population * FOOD_PER_COLONIST_PER_TICK;
  let stock = state.resources.food;
  let carry = state.foodSpoilCarry;
  let ticks = 0;
  while (stock > 0 && ticks < 10000) {
    const afterHarvest = stock + production;
    const loss = spoilFood(afterHarvest, carry, rate);
    carry = loss.carry;
    stock = afterHarvest - loss.spoiled - need;
    ticks += 1;
  }
  return stock > 0 ? null : ticks;
}

/** Exact outcome of the coming tick for food (pure). */
interface FoodTickProjection {
  /** Harvest of the tick (staffed farms + Center trickle, as the phase reads it). */
  production: number;
  /** Units the colonists will really eat (the need is capped by the stock). */
  eaten: number;
  /** Conservation loss the phase will apply (whole units, carry folded in). */
  spoiled: number;
  /** Surplus destroyed by the storage cap at the end of the tick. */
  wasted: number;
  /** Stock after the tick. */
  stock: number;
  /** stock − current stock: the real per-tick change. */
  net: number;
}

/**
 * Ticks until the granary reaches its cap, walked on the law the phase will
 * apply (production → conservation → consumption), one tick at a time —
 * `stock / net` would promise an arrival that spoilage keeps postponing.
 *
 * Symmetric with `foodTicksRemaining` (Step102): the shortage countdown says
 * when the stock reaches 0, this one says when it reaches the cap, so a colony
 * at 170/180 with +6/tick learns about the waste BEFORE the first tick that
 * destroys it. 0 means the granary is full now; null means it never fills —
 * the law's fixed point sits below the cap, or nobody keeps the granary
 * (`hasKeepers`: the Center's trickle does fill an empty opening, and nothing
 * is lost there, so there is no risk to announce).
 *
 * Same basis as the projection: the ticks being walked are the ones ahead, and
 * the harvest of a given tick is read once (a season boundary inside the walk
 * is a forecast error the shortage countdown shares).
 */
export function foodTicksToCap(state: GameState): number | null {
  if (!hasKeepers(state)) return null;
  const cap = foodCapacity(state);
  if (state.resources.food >= cap) return 0;
  if (cap <= 0) return null;
  const production = foodProductionForTick(state, state.tick + 1);
  const rate = foodSpoilageRate(state.tick + 1);
  const need = state.population * FOOD_PER_COLONIST_PER_TICK;
  let stock = state.resources.food;
  let carry = state.foodSpoilCarry;
  for (let ticks = 1; ticks <= 10000; ticks++) {
    const harvest = stock + production;
    const loss = spoilFood(harvest, carry, rate);
    carry = loss.carry;
    const afterSpoilage = harvest - loss.spoiled;
    const next = Math.min(afterSpoilage - Math.min(afterSpoilage, need), cap);
    if (next >= cap) return ticks;
    // The law is deterministic with a constant harvest: a stock that did not
    // rise will never rise, so the cap is out of reach.
    if (next <= stock) return null;
    stock = next;
  }
  return null;
}

/**
 * Projection of the coming tick, in the pipeline's own order (Step069):
 * production, then conservation, then consumption, then the storage cap.
 * Same primitives as the phases (`foodProductionPerTick`, `spoilFood`,
 * `foodCapacity`), so a projection can never drift from the tick it
 * predicts — `tests/cockpit-forecast.test.ts` pins that equality.
 *
 * Event windfalls (bountiful harvest) resolve at the END of a tick and are
 * not part of the law: a projection states the tick's own arithmetic.
 */
export function projectFoodTick(state: GameState): FoodTickProjection {
  // The COMING tick: the tick phase advances the clock before it harvests, so a
  // projection that read the current season would promise a spring harvest for
  // a winter tick at every boundary (Step070).
  const production = foodProductionForTick(state, state.tick + 1);
  const harvest = state.resources.food + production;
  // Mirror of the phase: no keeper, no loss (Step101). The carried fraction
  // is not consumed either, so the projection matches the tick exactly.
  const loss = foodSpoils(state)
    ? spoilFood(harvest, state.foodSpoilCarry, foodSpoilageRate(state.tick + 1))
    : { spoiled: 0, carry: state.foodSpoilCarry };
  const afterSpoilage = harvest - loss.spoiled;
  const eaten = Math.min(afterSpoilage, state.population * FOOD_PER_COLONIST_PER_TICK);
  const afterEating = afterSpoilage - eaten;
  const stock = Math.min(afterEating, foodCapacity(state));
  return {
    production,
    eaten,
    spoiled: loss.spoiled,
    wasted: afterEating - stock,
    stock,
    net: stock - state.resources.food,
  };
}
