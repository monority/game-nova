import type { GameState } from "@/domain/simulation/state.js";
import { isActive } from "@/domain/building/building.js";
import {
  environmentalQuality,
  MIN_QUALITY_FOR_ADMISSION,
} from "@/domain/environment/environment.js";
import { housingOf } from "@/domain/building/residence.js";
import {
  WATER_DEPARTURE_INTERVAL_TICKS,
  WATER_DEPARTURE_POPULATION_FLOOR,
  WATER_PRESSURE_MAX,
} from "@/domain/water/water.js";

/**
 * Housing capacity = what the active operational houses sleep (Step104: a
 * house holds one colonist at level 1, two at level 2, three at level 3, so the
 * residence ladder is the growth path rather than a footprint count).
 */
export function housingCapacity(state: GameState): number {
  let capacity = 0;
  for (const building of Object.values(state.buildings)) {
    if (!isActive(building)) continue;
    capacity += housingOf(building);
  }
  return capacity;
}

/** Colonists lost per unfed tick (Step055 option B: gradual, never a wipe). */
export const STARVATION_LOSS_PER_TICK = 1;

/**
 * Food a colony must harvest ABOVE its own mouths before admitting another.
 *
 * One, not two: the shipped opening gathers `5 huts x 2 + 1` from the Center =
 * 11 food for 10 mouths — an exact margin of +1. At +2 the eleventh colonist
 * could never arrive (`e2e/onboarding.spec.ts`, `tests/worldState.test.ts`),
 * and the promise "a house adds one" would be false on the board every player
 * starts on. One is also the fix: admission can no longer spend the granary,
 * because it requires a surplus THIS tick.
 */
const ADMISSION_SURPLUS = 1;

/**
 * The food half of the admission gate, in one place (Step166): the tick reads
 * it with its own harvest, the alerts with the coming tick's projection, so no
 * surface can state a rule the population phase does not apply.
 */
export function harvestAllowsAdmission(state: GameState, foodProduced: number): boolean {
  return foodProduced >= state.population + ADMISSION_SURPLUS;
}

/**
 * Population phase: gradual starvation + admission (Step055 option B).
 *
 * An unfed tick removes ONE colonist, never the whole population: the
 * loss stays readable and leaves the player the ticks needed to correct
 * the deficit. Admission is the deterministic growth mechanism: one
 * colonist per tick while housing is vacant and the HARVEST can feed the
 * colony it would join (Step166). The old rule (`food > 0`) spent the
 * granary; it was latent on the shipped board only because the ten beds are
 * full at tick 0, and it bit the moment a bed freed (measured: 16 beds, 11
 * harvest, granary 0 at tick 10, one colonist lost). Water gate (Step077):
 * admission requires the water actually SERVED this tick, not the residual
 * stock. Wells produce before the colonists drink, so
 * an exactly balanced colony ends every tick at 0 water while serving every
 * colonist; testing that stock froze growth for good, silently. The served
 * count is the law the shortage alert already uses — min(stock + production,
 * need). At population 0 it holds trivially (0 >= 0), which subsumes the old
 * bootstrap exemption.
 */
export function updatePopulation(
  state: GameState,
  foodProduced: number,
  fedColonists: number,
  servedWater: number,
): void {
  if (fedColonists < state.population) {
    state.population = Math.max(0, state.population - STARVATION_LOSS_PER_TICK);
  }

  if (
    state.population < housingCapacity(state) &&
    harvestAllowsAdmission(state, foodProduced) &&
    servedWater >= state.population &&
    // environmental gate (Step014): growth stops in degraded air; the
    // bootstrap exemption mirrors the water rule
    (state.population === 0 || environmentalQuality(state) >= MIN_QUALITY_FOR_ADMISSION)
  ) {
    state.population += 1;
  }
}

/**
 * Hydric departures (Step081, Step080 model B): ten CONSECUTIVE ticks at
 * maximum pressure — not every tenth tick of the global clock.
 *
 * Step079 measured why the clock failed: a crisis that started at t48 produced
 * a departure at t50, two ticks of real crisis, because 50 happened to be a
 * multiple of ten. The counter makes the rule true: it advances only while the
 * gauge is at its maximum, and any tick of coverage resets it, so an
 * interrupted crisis restarts a full ten.
 *
 * It is persisted `waterCrisisTicks` (save v21), never encoded in the gauge:
 * the gauge keeps its own law and the counter only observes it.
 *
 * The floor of 2 is the smallest colony that can still staff a farm and a well,
 * so thirst never wipes the settlement: it can drain it to a stall the player
 * must break, never to a defeat the player never chose.
 */
export function waterDepartureDue(state: GameState): boolean {
  return (
    state.waterPressure >= WATER_PRESSURE_MAX &&
    state.waterCrisisTicks >= WATER_DEPARTURE_INTERVAL_TICKS &&
    state.population > WATER_DEPARTURE_POPULATION_FLOOR
  );
}

/**
 * Ticks until the next departure, or null when none can occur (gauge below its
 * maximum, or the population floor reached). Read straight off the counter, so
 * the panel's countdown is the simulation's own number.
 */
export function ticksUntilWaterDeparture(state: GameState): number | null {
  if (state.waterPressure < WATER_PRESSURE_MAX) return null;
  if (state.population <= WATER_DEPARTURE_POPULATION_FLOOR) return null;
  return Math.max(0, WATER_DEPARTURE_INTERVAL_TICKS - state.waterCrisisTicks);
}

/**
 * The single crisis step of a tick (rule D: one call site, one execution).
 * Advances the counter, then applies at most ONE departure. Returns how many
 * colonists left (0 or 1).
 *
 * Convention, applied everywhere: the tick that REACHES the maximum is the
 * first critical tick — the gauge is read after its own update, so the tenth
 * such tick is the departure, exactly nine ticks later.
 *
 * At the floor the counter freezes at the maximum instead of resetting: the
 * crisis is not forgiven, the colony simply has nobody left to lose, and no
 * departure is queued for later.
 */
export function updateWaterCrisis(state: GameState): number {
  if (state.waterPressure < WATER_PRESSURE_MAX) {
    state.waterCrisisTicks = 0;
    return 0;
  }
  state.waterCrisisTicks = Math.min(
    WATER_DEPARTURE_INTERVAL_TICKS,
    state.waterCrisisTicks + 1,
  );
  if (!waterDepartureDue(state)) return 0;
  state.population -= 1;
  state.waterCrisisTicks = 0;
  return 1;
}
