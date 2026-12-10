import type { GameState } from "@/domain/simulation/state.js";
import {
  commercePerTick,
  connectedWorkshops,
  maintenancePerTick,
  operationalBuildingCount,
  taxesPerTick,
} from "@/domain/economy/economy.js";
import {
  crowdingCostPerTick,
  waterEmergencyCostPerTick,
} from "@/domain/economy/economy.bills.js";
import { plankThroughput } from "@/domain/production/transformation.js";
import { housingCapacity } from "@/domain/population/population.js";
import {
  satisfactionPalier,
  ticksUntilDiscontentDeparture,
} from "@/domain/population/satisfaction.js";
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
import { heatingDemand } from "@/domain/building/heating.js";
import { waterProductionPerTick, workingFarms } from "@/domain/production/production.js";
import { workingGatheringHuts } from "@/domain/production/gathering.js";
import { ticksUntilToolBill, toolReserveTarget } from "@/domain/building/tools.js";
import { waterPressureLevel, waterServed } from "@/domain/water/water.js";
import { forecastFoodReserve, forecastLeanSeason } from "@/domain/storage/reserve.forecast.js";
import type { TickFlows } from "@/domain/simulation/tick.js";
import type { BuildingActivityReason } from "@/domain/building/activity.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { getStaffingOverview, type StaffingOverview } from "../staffing.js";
import type { ColonyStats, IdleCause, IdleWorkplace } from "./types.js";

/**
 * The five sections of the colony ledger, read over one `readInputs` pass
 * (Step168 split out of `stats.ts`): survival, people, bills, environment and
 * money. Nothing here assembles the object — `getColonyStats` does.
 */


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
export function readInputs(state: GameState, staffing: StaffingOverview | undefined): StatsInputs {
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
  | "heatingWoodPerTick"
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
>;

/** Food, water, season: the four things that end a colony. */
export function readSurvival(state: GameState, flows: TickFlows | undefined, inputs: StatsInputs): SurvivalStats {
  const { season, lean, reserve, servedWater, waterBill } = inputs;
  return {
    seasonLabel: season.label,
    seasonTicksLeft: ticksLeftInSeason(state.tick),
    seasonLean: season.lean,
    heatingWoodPerTick: heatingDemand(state),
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
    waterPressureLevel: waterPressureLevel(state.waterPressure, state.rules.water),
    waterUnserved: Math.max(0, state.population - servedWater),
    waterEmergencyCostPerTick: waterBill,
    waterCrisisTicks: state.waterCrisisTicks,
  };
}

type PeopleStats = Pick<
  ColonyStats,
  | "population"
  | "housingCapacity"
  | "satisfaction"
  | "satisfactionPalier"
  | "discontentTicksAway"
  | "staffedWorkplaces"
  | "eligibleWorkplaces"
  | "spareWorkers"
  | "idleWorkplaces"
>;

/** The colony itself: who lives here, who works, and who is left out. */
export function readPeople(state: GameState, inputs: StatsInputs): PeopleStats {
  const { overview } = inputs;
  return {
    population: state.population,
    housingCapacity: housingCapacity(state),
    satisfaction: state.satisfaction,
    satisfactionPalier: satisfactionPalier(
      state.satisfaction,
      state.rules.satisfaction.discontentThreshold,
    ),
    discontentTicksAway: ticksUntilDiscontentDeparture(state),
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
export function readBills(state: GameState, inputs: StatsInputs): BillStats {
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

export function readEnvironment(state: GameState, inputs: StatsInputs): EnvironmentStats {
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
export function readMoney(state: GameState, inputs: StatsInputs): MoneyStats {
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
