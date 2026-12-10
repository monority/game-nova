import type { GameState } from "@/domain/simulation/state.js";
import { FOOD_SPOILAGE_RATE_PER_TICK } from "@/content/conservation.js";
import { FOOD_PER_COLONIST_PER_TICK } from "@/domain/production/production.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { SEASONS } from "@/content/seasons.js";
import { ticksUntilLeanSeason } from "@/domain/season/season.js";
import {
  foodEquilibriumStock,
  foodSpoilageRate,
  foodTicksRemaining,
  leanSeasonSpoilageRate,
  projectFoodTick,
} from "@/domain/storage/spoilage.js";
import {
  FOOD_RESERVE_TICKS,
  foodProductionForReserve,
  foodReserveStatus,
  type FoodReserveStatus,
} from "./reserve.js";

/**
 * Les PRÉVISIONS de la réserve (Step170, extraites de `reserve.ts` : 380 lignes
 * faisaient deux métiers).
 *
 * - `reserve.ts` décide ce qu'il faut construire (combien de fermes) ;
 * - ce module-ci applique la même loi à la colonie qui existe déjà, pour que le
 *   cockpit annonce avant que ça n'arrive.
 *
 * La dépendance ne va que dans un sens (`forecast` → `reserve`), donc aucune
 * boucle d'import : la doctrine reste la seule à décider, et la prévision ne
 * fait que la lire. Aucune formule n'est recopiée.
 */

/**
 * What the lean season will cost the granary (Step070).
 *
 * The season is only affordable if the store covers it, so the cockpit has to
 * say the number before it arrives, in the doctrine's own currency (units of
 * food).
 *
 * The number is a SAFE UPPER BOUND, not a prediction, and the bound comes from
 * the season's own law: the colony never parks the farms it needs to eat, so
 * winter production is at least consumption and the store can only fall by
 * conservation. Assuming exactly `production = consumption` for the whole
 * season, the store decays as `S ← 0.97·S − 0.03·pop`, closed form
 * `S_n = rⁿ·S − pop·(1 − rⁿ)`. That is the most the season can take; a colony
 * that keeps its surplus farms working loses less (measured at pop 24: bound
 * 71, real dip 49). No farm count is re-derived here — duplicating the
 * affordability rule would be a second law to keep in sync.
 */
interface LeanSeasonOutlook {
  /** 0 while the lean season runs, N when it starts in N ticks. */
  ticksAway: number;
  /** Length of the lean season, in ticks. */
  ticks: number;
  /** Food the season will have to take from the granary (0 if it covers itself). */
  shortfall: number;
  stock: number;
  /** The granary holds what the season will cost. */
  covered: boolean;
}

export function forecastLeanSeason(state: GameState): LeanSeasonOutlook {
  const leanTicks = SEASONS.filter((s) => s.lean).reduce((sum, s) => sum + s.ticks, 0);
  const ticksAway = ticksUntilLeanSeason(state.tick);
  if (leanTicks === 0) {
    return { ticksAway, ticks: 0, shortfall: 0, stock: state.resources.food, covered: true };
  }
  const stock = state.resources.food;
  // The season's OWN rate, tech included (Step153): the outlook must quote the
  // winter rate while the colony is still in autumn. It used to quote the 3%
  // base, so the one screen meant to warn about winter was the one lying.
  const keep = Math.pow(1 - leanSeasonSpoilageRate(), leanTicks);
  // production = consumption for every tick of the season (the upper bound)
  const worstEnd = stock * keep - state.population * (1 - keep);
  return {
    ticksAway,
    ticks: leanTicks,
    shortfall: Math.max(0, Math.ceil(stock - worstEnd)),
    stock,
    covered: worstEnd > 0,
  };
}

/**
 * Reserve view of the colony as it stands (Step069): the same law as
 * `planFoodReserve`, applied to the production the colony already runs, so the
 * cockpit reports the simulation instead of a second doctrine. Every quantity
 * comes from the tick's own primitives — the projection applies production,
 * conservation, consumption and the storage cap in that order, `autonomyTicks`
 * walks the same law, and the target is `FOOD_RESERVE_TICKS` of consumption.
 */
export interface FoodReserveForecast {
  /** Harvest of the coming tick (staffed farms + Center trickle). */
  productionPerTick: number;
  /** Need of the coming tick (`population × FOOD_PER_COLONIST_PER_TICK`). */
  consumptionPerTick: number;
  /** Conservation loss the coming tick will really apply. */
  spoilagePerTick: number;
  /** Exact stock change of the coming tick (carry and storage cap included). */
  netPerTick: number;
  stock: number;
  /** Stock after the coming tick, in the pipeline's order. */
  projectedStock: number;
  targetTicks: number;
  target: number;
  capacity: number;
  capacityShort: boolean;
  /** Where the granary settles with this production (0 when it drains). */
  equilibrium: number;
  /** Production that would hold the target (`P(R)`, float). */
  productionForTarget: number;
  /** Ticks of consumption the stock covers; null when it never empties. */
  autonomyTicks: number | null;
  status: FoodReserveStatus;
}

export function forecastFoodReserve(
  state: GameState,
  ticks: number = FOOD_RESERVE_TICKS,
): FoodReserveForecast {
  const population = state.population;
  const capacity = foodCapacity(state);
  const target = population * ticks;
  const projection = projectFoodTick(state);
  // Coming tick's rate, the same basis as the projection (Step153).
  const rate = foodSpoilageRate(state.tick + 1);
  const steady = foodEquilibriumStock(population, projection.production, rate);
  // Past the cap the granary holds at most `capacity`, whatever the law says.
  const equilibrium = Math.max(0, Math.min(steady, capacity));
  const capacityShort = target > capacity - 1;
  return {
    productionPerTick: projection.production,
    consumptionPerTick: population * FOOD_PER_COLONIST_PER_TICK,
    spoilagePerTick: projection.spoiled,
    netPerTick: projection.net,
    stock: state.resources.food,
    projectedStock: projection.stock,
    targetTicks: ticks,
    target,
    capacity,
    capacityShort,
    equilibrium,
    productionForTarget: foodProductionForReserve(population, target, rate),
    autonomyTicks: foodTicksRemaining(state),
    status: foodReserveStatus({
      stock: state.resources.food,
      equilibrium,
      target,
      capacityShort,
    }),
  };
}

/**
 * Largest population the food economy funds at the reserve target: the
 * ceiling where `min(steady stock, granary) ≥ population × ticks`. Monotone in
 * population (the steady stock falls as eaters are added), so the scan below
 * stops at the first failure. This is the number the cockpit must report as
 * "capacity": `floor(production)` credits a resident the 3% loss will kill
 * (measured Step069: 19 residents claimed, 16 funded).
 */
export function foodSustainablePopulation(
  production: number,
  capacity: number,
  ticks: number = FOOD_RESERVE_TICKS,
  rate: number = FOOD_SPOILAGE_RATE_PER_TICK,
): number {
  let population = 0;
  // Safety bound: a colony of 1000 is far past any shipped world, and the
  // loop stops at the first infeasible count anyway.
  while (population < 1000) {
    const next = population + 1;
    const steady = foodEquilibriumStock(next, production, rate);
    if (Math.min(steady, capacity) < next * ticks) break;
    population = next;
  }
  return population;
}
