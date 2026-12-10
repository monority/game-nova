import type { GameState } from "@/domain/simulation/state.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  WATER_PER_SERVED_COLONIST_PER_TICK,
  foodProductionPerTick,
  waterProductionPerTick,
} from "@/domain/production/production.js";
import { compareCellCoords } from "@/domain/shared/cells.js";
import { isFoodPost } from "@/domain/building/building.js";
import { waterBalancePerTick } from "@/domain/water/water.js";
import { foodTicksRemaining, foodTicksToCap, projectFoodTick } from "@/domain/storage/spoilage.js";
import { waterCapacity } from "@/domain/storage/storage.js";
import { forecastFoodReserve, type FoodReserveForecast } from "@/domain/storage/reserve.forecast.js";
import type { StaffingOverview } from "./staffing.js";
import { environmentAlerts } from "./alerts/environment.js";
import { eventAlerts } from "./alerts/events.js";
import {
  foodCountdownAlert,
  foodReserveAlert,
  foodSpoilageAlert,
  foodStorageAlert,
} from "./alerts/food.js";
import { moneyAlert } from "./alerts/money.js";
import { toolBillAlert } from "./alerts/tools.js";
import { isAlert, type Alert } from "./alerts/types.js";
import { waterPressureAlert, waterServedAlert, waterStorageAlert } from "./alerts/water.js";
import { woodAlerts } from "./alerts/wood.js";
import { discontentAlert, workforceAlerts } from "./alerts/workforce.js";

/**
 * Derived analysis views (docs/DATA-CONTRACTS.md §5, docs/game/09-UI-UX.md).
 * Alerts communicate states, never instructions (design rule §7).
 */

export type SurvivalResource = "food" | "water";

export interface ResourceForecast {
  resource: SurvivalResource;
  productionPerTick: number;
  consumptionPerTick: number;
  /**
   * Conservation loss the coming tick will apply (Step067, exact basis since
   * Step069: computed on the post-harvest stock, as the phase does). 0 for
   * water, which does not degrade.
   */
  spoilagePerTick: number;
  /** production − consumption: the harness balance, spoilage excluded. */
  balancePerTick: number;
  /**
   * Exact stock change of the coming tick, in the pipeline's order
   * (production → conservation → consumption → storage cap). Equals
   * `balance − spoilage` while the colony eats its full need and is not at
   * the cap; differs when it starves or wastes at the cap, and the exact
   * value is the one the tick will show.
   */
  netPerTick: number;
  stock: number;
  /**
   * Ticks until the stock empties, under the law the tick actually applies
   * (spoilage shrinks with the stock, so stock / (−net) would overstate it).
   * null when the granary never empties: the law's fixed point is positive,
   * which `production >= consumption` does NOT guarantee at 3%/tick.
   */
  ticksRemaining: number | null;
  /**
   * Ticks until the stock reaches its cap, under the same law (Step102). The
   * symmetric half of `ticksRemaining`: a colony learns it will waste before
   * the first tick that wastes. 0 = at the cap now; null = never fills
   * (food: the law's fixed point is below the cap, or nobody keeps it).
   */
  ticksToFull: number | null;
  /**
   * Food only (Step069): the Step068 reserve doctrine applied to THIS
   * colony — target, achievable reserve, autonomy and the deficit / thin /
   * building / funded / storage-limited status. The cockpit reads this
   * instead of re-deriving a forecast of its own.
   */
  reserve?: FoodReserveForecast;
}

/** The measurements one resource forecast is built from. */
interface ForecastParts {
  resource: SurvivalResource;
  production: number;
  consumption: number;
  stock: number;
  spoilage: number;
  net: number;
  ticksRemaining: number | null;
  ticksToFull: number | null;
  reserve?: FoodReserveForecast;
}

function resourceForecast(parts: ForecastParts): ResourceForecast {
  return {
    resource: parts.resource,
    productionPerTick: parts.production,
    consumptionPerTick: parts.consumption,
    spoilagePerTick: parts.spoilage,
    balancePerTick: parts.production - parts.consumption,
    netPerTick: parts.net,
    stock: parts.stock,
    ticksRemaining: parts.ticksRemaining,
    ticksToFull: parts.ticksToFull,
    ...(parts.reserve ? { reserve: parts.reserve } : {}),
  };
}

export function getResourceSummaries(state: GameState): Record<SurvivalResource, ResourceForecast> {
  const pop = state.population;
  const foodProduction = foodProductionPerTick(state);
  const waterProduction = waterProductionPerTick(state);
  const foodConsumption = pop * FOOD_PER_COLONIST_PER_TICK;
  // Forecast consumption is the need, not the served amount (F12): showing
  // min(stock, need) turned a shortage into a fake surplus. The served amount
  // remains the shortage signal in getAlerts.
  const waterConsumption = pop * WATER_PER_SERVED_COLONIST_PER_TICK;

  // Food goes through the tick's own projection (Step069): the harvest and the
  // conservation loss of the coming tick are read in the pipeline's order, so
  // the numbers shown are the numbers the tick will apply.
  const foodTick = projectFoodTick(state);
  const waterBalance = waterBalancePerTick(waterProduction, pop);
  return {
    food: resourceForecast({
      resource: "food",
      production: foodProduction,
      consumption: foodConsumption,
      stock: state.resources.food,
      spoilage: foodTick.spoiled,
      net: foodTick.net,
      ticksRemaining: foodTicksRemaining(state),
      ticksToFull: foodTicksToCap(state),
      reserve: forecastFoodReserve(state),
    }),
    // Water does not degrade and 1/tick per colonist is exact, so a linear
    // stock / deficit division IS the law here — no projection needed.
    water: resourceForecast({
      resource: "water",
      production: waterProduction,
      consumption: waterConsumption,
      stock: state.resources.water,
      spoilage: 0,
      net: waterBalance,
      ticksRemaining:
        waterBalance < 0 ? Math.floor(state.resources.water / -waterBalance) : null,
      // Water has neither spoilage nor a served-amount shortfall once it is
      // rising, so stock + net × n is exact and the division is the law.
      ticksToFull:
        waterBalance > 0
          ? Math.max(0, Math.ceil((waterCapacity(state) - state.resources.water) / waterBalance))
          : null,
    }),
  };
}

/** Drill-down: the buildings contributing to a survival resource. */
interface ResourceContributor {
  id: string;
  type: string;
  x: number;
  y: number;
  staffed: boolean;
  active: boolean;
}

export interface ResourceContributors {
  resource: SurvivalResource;
  producers: ResourceContributor[];
  /** Aggregate consumer: the population. */
  consumptionPerTick: number;
}

export function getResourceContributors(
  state: GameState,
  resource: SurvivalResource,
): ResourceContributors {
  const type = resource === "food" ? "farm" : "well";
  const producers: ResourceContributor[] = Object.values(state.buildings)
    // Step153: a food producer is a farm OR a gathering hut (isFoodPost) — the
    // drill-down said "no producing building" while five huts fed the colony.
    .filter((b) => (resource === "food" ? isFoodPost(b.type) : b.type === type))
    .map((b) => ({
      id: b.id,
      type: b.type,
      x: b.x,
      y: b.y,
      staffed: b.staffed,
      active: b.active,
    }))
    .sort(compareCellCoords);
  return {
    resource,
    producers,
    consumptionPerTick:
      state.population *
      (resource === "food" ? FOOD_PER_COLONIST_PER_TICK : WATER_PER_SERVED_COLONIST_PER_TICK),
  };
}

export type { Alert, AlertSeverity } from "./alerts/types.js";

/**
 * The alert stream (Step098 split): every rule now lives with the domain that
 * owns it — `alerts/food.ts`, `alerts/water.ts`, `alerts/wood.ts`,
 * `alerts/tools.ts`, `alerts/money.ts`, `alerts/environment.ts`,
 * `alerts/workforce.ts`, `alerts/events.ts` — and this function is the ORDER.
 * The sequence is the behaviour, so it stays visible in one place: what is
 * happening now (events), then survival, then the storage ceilings and the wood
 * line, the bill, the money, the air, and the workforce (vacancies for want of
 * hands, then access). Moving a rule means moving it here, where a reader can
 * see it.
 *
 * `summaries` is optional: refreshStats (boot) already computes
 * getResourceSummaries once per tick and passes it in — avoiding a duplicate
 * projection. `staffing` is optional the same way (Step096): the caller that
 * already has this tick's assignment passes it instead of paying for a second
 * derivation.
 */
export function getAlerts(
  state: GameState,
  summaries: Record<SurvivalResource, ResourceForecast> = getResourceSummaries(state),
  staffing?: StaffingOverview,
): Alert[] {
  // Step167 : sans Centre, il n'y a pas de colonie à avertir. Le village de
  // départ est VIDE et le joueur n'a pas encore posé son ancre : les alertes
  // de famine et de grenier décrivent alors un village qui n'existe pas (mesuré
  // sur le premier écran : trois lignes rouges avant le premier geste). La note
  // de départ nomme l'action, et les alertes reviennent au tick qui suit la pose.
  const hasAnchor = Object.values(state.buildings).some((b) => b.type === "colonyCenter");
  if (!hasAnchor) return [];
  return [
    ...eventAlerts(state),
    foodCountdownAlert(state, summaries),
    waterServedAlert(state),
    waterPressureAlert(state),
    foodStorageAlert(state, summaries),
    foodSpoilageAlert(state, summaries),
    foodReserveAlert(summaries),
    ...woodAlerts(state),
    toolBillAlert(state),
    waterStorageAlert(state, summaries),
    moneyAlert(state),
    ...environmentAlerts(state),
    ...workforceAlerts(state, staffing),
    // Step167 P3: the mood last, after the causes that lower it: by the time
    // the player reads "a colonist leaves in 12 ticks", the missing bed, food
    // or water is already named above.
    discontentAlert(state),
  ].filter(isAlert);
}
