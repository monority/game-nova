import type { GameState } from "@/domain/simulation/state.js";
import { isActive } from "@/domain/building/building.js";
import {
  environmentalQuality,
  MIN_QUALITY_FOR_ADMISSION,
} from "@/domain/environment/environment.js";
import { housingCapacity } from "./population.js";

/**
 * Satisfaction (Step167 P3): the share of the colony whose needs of the CURRENT
 * age were covered this tick, as a percentage the player can read.
 *
 * One law, one function: the tick writes the number (and its consequences), the
 * panel only displays it. Nothing is invented — the two counts come from the
 * harvest phase (`fedColonists`, `waterServed`), the beds from the residence
 * ladder, the air from the environment stock, and the comfort from the active
 * parks.
 *
 * The needs open with the age:
 * - Age 1: ate, drank, and has a bed. The roof is a need from the FIRST age
 *   (Step167 §1.1.1): five colonists and no house is a legal start, and it is
 *   also why the bar is empty at tick 1 instead of pretending the village is
 *   content.
 * - Age 2: + breathable air (`MIN_QUALITY_FOR_ADMISSION`). One global reading,
 *   so a foul sky lowers EVERY colonist at once — the same threshold the
 *   admission gate already uses, never a second number.
 * - Age 3: + comfort, as a count and not a distance (no spatial law links a
 *   park to a house, and inventing one would be a second chantier): one active
 *   park covers ten inhabitants. Beyond that count the surplus is not
 *   satisfied, so the bar states the missing park before the player guesses it.
 */

/** Below this percentage the village is `precaire` — the departure band. */
export const DISCONTENT_THRESHOLD = 50;
/** Consecutive ticks below the threshold before one colonist leaves. */
// Step167-bis (propriétaire, 2026-12-08) : « on n'a pas le temps de découvrir
// le jeu ». À 60 ticks (30 s à 1×), le village démarre à 0 % — cinq colons,
// aucun toit — et perd un habitant avant que le joueur ait posé sa deuxième
// maison. 240 ticks laissent deux minutes de vraie découverte.
export const DISCONTENT_DEPARTURE_TICKS = 240;
/** Inhabitants one active park makes comfortable (Age 3). */
export const COMFORT_POPULATION_PER_PARK = 10;
/** The age that adds the air need (and the age that adds comfort). */
const AIR_NEED_AGE = 2;
const COMFORT_NEED_AGE = 3;

/** The named bands under the percentage, worst first. */
export type SatisfactionPalier = "precaire" | "fragile" | "correct" | "prospere";

/** Lower bound of every band above `precaire`. Ordered, so the read is a loop. */
const PALIER_FLOORS: ReadonlyArray<[SatisfactionPalier, number]> = [
  ["prospere", 85],
  ["correct", 70],
  ["fragile", 50],
];

export function satisfactionPalier(percent: number): SatisfactionPalier {
  for (const [palier, floor] of PALIER_FLOORS) {
    if (percent >= floor) return palier;
  }
  return "precaire";
}

/** Active parks: finished and operational, the same test the air phase applies. */
function activeParks(state: GameState): number {
  let parks = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type === "park" && isActive(building)) parks += 1;
  }
  return parks;
}

/**
 * The percentage itself. `fed` is the count the harvest actually fed and
 * `served` the count it actually watered — both measured on the population of
 * the tick that drank and ate, which is why the tick calls this BEFORE
 * admission.
 *
 * No inhabitants: 100 %. There is no mouth to dissatisfy, and it is the
 * population gate — not this bar — that keeps an empty village from looking
 * prosperous.
 */
export function satisfactionPercent(state: GameState, fed: number, served: number): number {
  const population = state.population;
  if (population === 0) return 100;

  let satisfied = Math.min(population, fed, served, housingCapacity(state));
  if (state.age >= COMFORT_NEED_AGE) {
    satisfied = Math.min(satisfied, COMFORT_POPULATION_PER_PARK * activeParks(state));
  }
  if (state.age >= AIR_NEED_AGE && environmentalQuality(state) < MIN_QUALITY_FOR_ADMISSION) {
    satisfied = 0;
  }
  return Math.round((100 * satisfied) / population);
}

/**
 * The tick's satisfaction step: writes the percentage, the ticks spent in the
 * current band (1 on the tick it is reached, 0 before any measurement), and the
 * discontent counter, then applies at most ONE departure.
 * Returns how many colonists left (0 or 1).
 *
 * The counter behaves like the hydric one (Step081): it advances only while the
 * village is in the `precaire` band and resets the moment it climbs out, so an
 * interrupted crisis restarts a full sixty ticks instead of resuming on the
 * global clock. A departure resets it too: the colonist who left is the answer
 * to the crisis, and the colony gets a fresh window to fix the rest.
 *
 * Bounded by construction (plan R8): the gates that make a colony `precaire`
 * are also the gates that freeze admission — no bed, no water, no surplus — so
 * the departed colonist does not walk back in on the next tick.
 */
export function updateSatisfaction(state: GameState, fed: number, served: number): number {
  const previousPalier = satisfactionPalier(state.satisfaction);
  state.satisfaction = satisfactionPercent(state, fed, served);
  const palier = satisfactionPalier(state.satisfaction);
  // A band that is REACHED starts at 1: the tick that arrives in it is the
  // first tick held, so the age doors can ask "held N ticks" without an
  // off-by-one. Only a change restarts the count.
  state.satisfactionPalierTicks =
    palier === previousPalier ? state.satisfactionPalierTicks + 1 : 1;

  if (state.satisfaction >= DISCONTENT_THRESHOLD) {
    state.mecontentementTicks = 0;
    return 0;
  }
  state.mecontentementTicks = Math.min(
    DISCONTENT_DEPARTURE_TICKS,
    state.mecontentementTicks + 1,
  );
  if (state.mecontentementTicks < DISCONTENT_DEPARTURE_TICKS || state.population === 0) {
    return 0;
  }
  state.population -= 1;
  state.mecontentementTicks = 0;
  return 1;
}

/**
 * Ticks until the announced departure, or null when nobody is unhappy — the
 * panel's countdown is the simulation's own counter, never a second estimate.
 */
export function ticksUntilDiscontentDeparture(state: GameState): number | null {
  if (state.satisfaction >= DISCONTENT_THRESHOLD) return null;
  return Math.max(0, DISCONTENT_DEPARTURE_TICKS - state.mecontentementTicks);
}
