import type { GameState } from "@/domain/simulation/state.js";
import {
  commercePerTick,
  connectedWorkshops,
  crowdingCostPerTick,
  maintenancePerTick,
  operationalBuildingCount,
  taxesPerTick,
  waterEmergencyCostPerTick,
} from "@/domain/economy/economy.js";
import { plankThroughput } from "@/domain/production/transformation.js";
import { housingCapacity, ticksUntilWaterDeparture } from "@/domain/population/population.js";
import {
  RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  housesOwingUpkeep,
} from "@/domain/building/residence.js";
import {
  environmentalQuality,
  pollutionFlows,
  pollutionTicksToAdmissionBlock,
} from "@/domain/environment/environment.js";
import { foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { hasKeepers, projectFoodTick } from "@/domain/storage/spoilage.js";
import { currentSeason, ticksLeftInSeason } from "@/domain/season/season.js";
import { waterProductionPerTick, workingFarms } from "@/domain/production/production.js";
import { workingGatheringHuts } from "@/domain/production/gathering.js";
import { ticksUntilToolBill, toolReserveTarget } from "@/domain/building/tools.js";
import {
  waterPressureLevel,
  waterServed,
  type WaterPressureLevel,
} from "@/domain/water/water.js";
import {
  forecastFoodReserve,
  forecastLeanSeason,
  type FoodReserveStatus,
} from "@/domain/storage/reserve.js";
import type { TickFlows } from "@/domain/simulation/tick.js";
import type { BuildingActivityReason } from "@/domain/building/activity.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { getStaffingOverview, type StaffingOverview } from "./staffing.js";

/** Derived read-only view for the UI (queries never mutate state). */

/**
 * Short English tag of a cause, one per verdict: a `Record`, so a new cause
 * cannot be added to `BuildingActivityReason` without being named here. The
 * panel's value column is ~156 px (Step075), so these stay two words at most;
 * the full sentences live in the inspection (`ACTIVITY_LABEL`, staffing.ts).
 */
const IDLE_CAUSE_TAG: Record<BuildingActivityReason, string> = {
  operational: "actif",
  no_workers: "sans ouvrier",
  insufficient_input: "sans matière",
  disconnected: "sans route",
  inactive: "au repos",
  under_construction: "en chantier",
  no_tools: "sans outils",
};

/** How many vacant posts of one kind share one cause. */
interface IdleCause {
  /** The assignment's own verdict (`buildingActivity`), never a re-reading. */
  reason: BuildingActivityReason;
  /** Player-facing English tag (`IDLE_CAUSE_TAG`). */
  label: string;
  count: number;
}

/** Visiting kinds of workplace that hold NO worker — a count, never a list. */
interface IdleWorkplace {
  type: BuildingType;
  /** Player-facing name from the catalog (`displayName`), never a re-label. */
  name: string;
  /** Vacant posts of this kind — the sum of `causes`. */
  count: number;
  /** Per-cause split, biggest group first (Step143). */
  causes: IdleCause[];
}

export interface ColonyStats {
  tick: number;
  population: number;
  /** Step070: the season the clock is in, and how long it lasts. */
  seasonLabel: string;
  seasonTicksLeft: number;
  /** The lean season: the harvest runs only as far as the granary pays. */
  seasonLean: boolean;
  /** Farms that work this tick, out of those staffed (differs in the lean season). */
  workingFarms: number;
  /**
   * Gathering huts that work this tick (Step152). A stone-age colony has no
   * farms at all, so a season row that only counted farms would read "0" over
   * five working food posts.
   */
  workingGatheringHuts: number;
  /** Ticks until the lean season starts (0 while it runs). */
  leanSeasonTicksAway: number;
  /** Food the lean season will take from the granary, conservation included. */
  leanSeasonShortfall: number;
  /** The granary holds what the coming lean season will cost. */
  leanSeasonCovered: boolean;
  housingCapacity: number;
  foodCapacity: number;
  waterCapacity: number;
  resources: GameState["resources"];
  /**
   * Conservation loss the coming tick will apply (Step067; exact post-harvest
   * basis since Step069, the same number the forecast reads).
   */
  foodSpoilagePerTick: number;
  /**
   * Food destroyed by the storage cap on the LAST tick; 0 before any tick.
   * Nothing is charged while the colony has no inhabitants (Step101): the
   * granary is then provisioning, nobody keeps it, and its overflow never
   * lowers the stock — the same rule that switches conservation off.
   */
  foodLostPerTick: number;
  /**
   * Step069: the Step068 reserve as the production actually holds it, in
   * ticks of consumption (`equilibrium / need`) — the number the doctrine is
   * written in. Null when the colony has no consumption to measure against.
   */
  foodReserveTicks: number | null;
  /** Target the reserve is measured against (`FOOD_RESERVE_TICKS`). */
  foodReserveTargetTicks: number;
  /** deficit / storage-limited / thin / building / funded. */
  foodReserveStatus: FoodReserveStatus;
  /** Water destroyed by the storage cap on the LAST tick. */
  waterLostPerTick: number;
  /** Colonists the coming tick can serve, over the need — 100 when nobody is thirsty. */
  waterCoveragePercent: number;
  /** Hydric pressure gauge (Step078), integer 0–100. */
  waterPressure: number;
  /** Band of the gauge: normal · tension · crisis · grave · critical. */
  waterPressureLevel: WaterPressureLevel;
  /**
   * Step079: colonists the coming tick cannot serve — the emergency bill's
   * basis, read with the water law's own served count (same as coverage).
   */
  waterUnserved: number;
  /** Step079: the emergency water bill in money/tick (0 below 75, 0 if all served). */
  waterEmergencyCostPerTick: number;
  /** Step081: consecutive ticks at maximum pressure, 0–10 (the departure clock). */
  waterCrisisTicks: number;
  /** Step079: ticks until the next hydric departure; null when none can occur. */
  waterDepartureTicksAway: number | null;
  /** Workforce fact (Step057 F5): replaces the former permanent alert. */
  staffedWorkplaces: number;
  eligibleWorkplaces: number;
  /**
   * Step143 R1: the third term, `population − staffed` — colonists that no
   * post employs. "22 / 26 staffed" reads the SAME whether 22 colonists fill
   * 22 of 26 posts, or 26 fill 22 of 26 with 4 hands standing idle; only
   * this number tells the two apart. It is not the vacant posts (that is
   * `eligible − staffed`, and the ratio already reads it). Never negative: a
   * colony can hold more posts than people, never more workers than people.
   */
  spareWorkers: number;
  /**
   * The ceiling's cost, by kind (Step095): workplaces the assignment left
   * without a worker, counted from its OWN verdict, so the panel cannot list a
   * post the tick staffed. "22 / 25 staffed" says a ratio; this says 2
   * workshops and a camp are not producing.
   *
   * Step143: exhaustive by CAUSE, not only "no hands". Reading `activity ===
   * "no_workers"` alone erased a workshop skipped by the conditional wood
   * budget (`insufficient_input`), a well off the road (`disconnected`) and a
   * post the player mothballed (`inactive`) — the vacant posts a player most
   * needs to find, since the first is the one the tick created and the other
   * two only they can undo. Each group carries the split, so the row names
   * why instead of blaming the workforce for a workshop defect.
   */
  idleWorkplaces: IdleWorkplace[];
  /**
   * D7 legibility: the tools the next bill will ask for, i.e. the workplaces
   * the tick will charge (0 while the law is off, and then no deadline).
   */
  toolBill: number;
  /** Ticks until the next tool bill lands; null while the law is off. */
  toolBillTicksAway: number | null;
  /**
   * Tools the coming bill cannot pay with the stock on hand — the workplaces
   * that would rest if nothing changed. Stable between bills, unlike the
   * rest itself, which lasts exactly one tick (D7's lost tick).
   *
   * Step119: this is ALSO the number of workplaces that rest, and the panel
   * says so. Not a second estimate — the bill charges one tool per staffed
   * workplace in canonical order and a workplace rests exactly when its own
   * tool cannot be taken, so "tools missing" and "posts that rest" are the
   * same integer by law. `tests/wear.test.ts` pins the equality on a real tick.
   */
  toolBillShort: number;
  /**
   * Step119: tools the level-3 houses will take at their own bill, on the same
   * 20-tick clock, charged AFTER the workplace bill (`housesOwingUpkeep` ×
   * `RESIDENCE_UPKEEP_TOOLS_PER_HOUSE`). The panel states it separately instead
   * of folding it into `toolBill`: the two bills are not paid in one pass, and
   * the houses' shortfall has no consequence in the shipped law yet (plan E).
   */
  residenceToolBill: number;
  pollution: number;
  envQuality: number;
  pollutionEmissionsPerTick: number;
  pollutionAbsorptionPerTick: number;
  pollutionNetPerTick: number;
  /** Ticks until air quality closes admission; null while pollution falls. */
  pollutionTicksToAdmissionBlock: number | null;
  taxesPerTick: number;
  commercePerTick: number;
  revenuePerTick: number;
  maintenancePerTick: number;
  /** What the people cost on top of the buildings (Step072). */
  crowdingPerTick: number;
  netMoneyPerTick: number;
  connectedWorkshops: number;
  operationalBuildings: number;
}

interface StatsInputs {
  season: ReturnType<typeof currentSeason>;
  lean: ReturnType<typeof forecastLeanSeason>;
  reserve: ReturnType<typeof forecastFoodReserve>;
  overview: StaffingOverview;
  servedWater: number;
  waterBill: number;
  pollution: ReturnType<typeof pollutionFlows>;
  toolBill: number;
  idleWorkplaces: IdleWorkplace[];
}

/** Vacant posts by kind, from the assignment's own verdict (Step143). */
function readIdleWorkplaces(overview: StaffingOverview): IdleWorkplace[] {
  const byType = new Map<BuildingType, Map<BuildingActivityReason, number>>();
  for (const entry of overview.entries) {
    if (entry.state === "staffed" || entry.activity === "under_construction") continue;
    let causes = byType.get(entry.type);
    if (!causes) {
      causes = new Map<BuildingActivityReason, number>();
      byType.set(entry.type, causes);
    }
    causes.set(entry.activity, (causes.get(entry.activity) ?? 0) + 1);
  }
  return [...byType]
    .map(([type, causes]) => {
      const split: IdleCause[] = [...causes]
        .map(([reason, count]) => ({ reason, label: IDLE_CAUSE_TAG[reason], count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      return {
        type,
        name: BUILDING_DEFINITIONS[type].displayName,
        count: split.reduce((sum, cause) => sum + cause.count, 0),
        causes: split,
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Everything the sections share, read once (Step096's single verdict rule). */
function readInputs(state: GameState, staffing: StaffingOverview | undefined): StatsInputs {
  // Step079: one reading of the served count feeds coverage, the unserved
  // count and the bill — a second estimate is how the panel and the tick drift.
  const servedWater = waterServed(
    state.resources.water,
    waterProductionPerTick(state),
    state.population,
  );
  const overview = staffing ?? getStaffingOverview(state);
  return {
    season: currentSeason(state),
    lean: forecastLeanSeason(state),
    reserve: forecastFoodReserve(state),
    overview,
    servedWater,
    waterBill: waterEmergencyCostPerTick(state),
    pollution: pollutionFlows(state),
    toolBill: toolReserveTarget(state),
    idleWorkplaces: readIdleWorkplaces(overview),
  };
}

type SurvivalStats = Pick<
  ColonyStats,
  | "seasonLabel"
  | "seasonTicksLeft"
  | "seasonLean"
  | "workingFarms"
  | "workingGatheringHuts"
  | "leanSeasonTicksAway"
  | "leanSeasonShortfall"
  | "leanSeasonCovered"
  | "foodCapacity"
  | "foodSpoilagePerTick"
  | "foodLostPerTick"
  | "foodReserveTicks"
  | "foodReserveTargetTicks"
  | "foodReserveStatus"
  | "waterCapacity"
  | "waterLostPerTick"
  | "waterCoveragePercent"
  | "waterPressure"
  | "waterPressureLevel"
  | "waterUnserved"
  | "waterEmergencyCostPerTick"
  | "waterCrisisTicks"
  | "waterDepartureTicksAway"
>;

/** Food, water, season: the four things that end a colony. */
function readSurvival(state: GameState, flows: TickFlows | undefined, inputs: StatsInputs): SurvivalStats {
  const { season, lean, reserve, servedWater, waterBill } = inputs;
  return {
    seasonLabel: season.label,
    seasonTicksLeft: ticksLeftInSeason(state.tick),
    seasonLean: season.lean,
    workingFarms: workingFarms(state),
    workingGatheringHuts: workingGatheringHuts(state),
    leanSeasonTicksAway: lean.ticksAway,
    leanSeasonShortfall: lean.shortfall,
    leanSeasonCovered: lean.covered,
    foodCapacity: foodCapacity(state),
    waterCapacity: waterCapacity(state),
    foodSpoilagePerTick: projectFoodTick(state).spoiled,
    // The cap's overflow is charged to a colony that keeps the granary
    // (Step101, `hasKeepers`). Measured on the empty opening: stock pinned at
    // 180 by the Center's trickle, 1/tick clamped away — the panel read that as
    // food lost while no inhabitant existed and the stock never fell.
    foodLostPerTick: hasKeepers(state) ? (flows?.foodWasted ?? 0) : 0,
    foodReserveTicks:
      reserve.consumptionPerTick > 0 ? reserve.equilibrium / reserve.consumptionPerTick : null,
    foodReserveTargetTicks: reserve.targetTicks,
    foodReserveStatus: reserve.status,
    waterLostPerTick: flows?.waterWasted ?? 0,
    waterCoveragePercent:
      state.population === 0 ? 100 : Math.round((100 * servedWater) / state.population),
    waterPressure: state.waterPressure,
    waterPressureLevel: waterPressureLevel(state.waterPressure),
    waterUnserved: Math.max(0, state.population - servedWater),
    waterEmergencyCostPerTick: waterBill,
    waterCrisisTicks: state.waterCrisisTicks,
    waterDepartureTicksAway: ticksUntilWaterDeparture(state),
  };
}

type PeopleStats = Pick<
  ColonyStats,
  | "population"
  | "housingCapacity"
  | "staffedWorkplaces"
  | "eligibleWorkplaces"
  | "spareWorkers"
  | "idleWorkplaces"
>;

/** The colony itself: who lives here, who works, and who is left out. */
function readPeople(state: GameState, inputs: StatsInputs): PeopleStats {
  const { overview } = inputs;
  return {
    population: state.population,
    housingCapacity: housingCapacity(state),
    staffedWorkplaces: overview.staffed,
    eligibleWorkplaces: overview.eligible,
    spareWorkers: Math.max(0, state.population - overview.staffed),
    idleWorkplaces: inputs.idleWorkplaces,
  };
}

type BillStats = Pick<
  ColonyStats,
  "toolBill" | "toolBillTicksAway" | "toolBillShort" | "residenceToolBill"
>;

/** What the colony owes in materials, and how soon. */
function readBills(state: GameState, inputs: StatsInputs): BillStats {
  return {
    toolBill: inputs.toolBill,
    toolBillTicksAway: ticksUntilToolBill(state),
    toolBillShort: Math.max(0, inputs.toolBill - Math.floor(state.resources.tools)),
    residenceToolBill: housesOwingUpkeep(state).length * RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  };
}

type EnvironmentStats = Pick<
  ColonyStats,
  | "pollution"
  | "envQuality"
  | "pollutionEmissionsPerTick"
  | "pollutionAbsorptionPerTick"
  | "pollutionNetPerTick"
  | "pollutionTicksToAdmissionBlock"
>;

function readEnvironment(state: GameState, inputs: StatsInputs): EnvironmentStats {
  const { pollution } = inputs;
  return {
    pollution: state.pollution,
    envQuality: environmentalQuality(state),
    pollutionEmissionsPerTick: pollution.emissions,
    pollutionAbsorptionPerTick: pollution.absorption,
    pollutionNetPerTick: pollution.net,
    pollutionTicksToAdmissionBlock: pollutionTicksToAdmissionBlock(state),
  };
}

type MoneyStats = Pick<
  ColonyStats,
  | "taxesPerTick"
  | "commercePerTick"
  | "revenuePerTick"
  | "maintenancePerTick"
  | "crowdingPerTick"
  | "netMoneyPerTick"
  | "connectedWorkshops"
  | "operationalBuildings"
>;

/** The ledger, from the shared pure economy functions (Step028). */
function readMoney(state: GameState, inputs: StatsInputs): MoneyStats {
  const taxes = taxesPerTick(state);
  const commerce = commercePerTick(state, plankThroughput(state));
  const maintenance = maintenancePerTick(state);
  const crowding = crowdingCostPerTick(state);
  return {
    taxesPerTick: taxes,
    commercePerTick: commerce,
    revenuePerTick: taxes + commerce,
    maintenancePerTick: maintenance,
    crowdingPerTick: crowding,
    netMoneyPerTick: taxes + commerce - maintenance - crowding - inputs.waterBill,
    connectedWorkshops: connectedWorkshops(state),
    operationalBuildings: operationalBuildingCount(state),
  };
}

/**
 * `flows` are the measurements of the last tick (Step067). Optional: without
 * them the per-tick losses read 0 rather than being invented — the canonical
 * stocks are unaffected either way.
 */
/**
 * Step096: `staffing` lets one tick's assignment serve every surface that
 * needs it. The overview was computed once here and once inside `getAlerts`
 * for the same tick (measured 0.12 ms twice, on ~0.7 ms of reads); the
 * parameter keeps a single verdict per tick without caching anything, so a
 * command that changes the colony can never read a stale one.
 *
 * Step162: the body is now five sections over one `readInputs` pass, so a
 * surface can read the ledger without walking the harvest.
 */
export function getColonyStats(
  state: GameState,
  flows?: TickFlows,
  staffing?: StaffingOverview,
): ColonyStats {
  const inputs = readInputs(state, staffing);
  return {
    tick: state.tick,
    resources: { ...state.resources },
    ...readPeople(state, inputs),
    ...readSurvival(state, flows, inputs),
    ...readBills(state, inputs),
    ...readEnvironment(state, inputs),
    ...readMoney(state, inputs),
  };
}
