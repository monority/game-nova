import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { cellKey } from "@/domain/shared/cells.js";
import { isActive, isFoodPost } from "@/domain/building/building.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  foodProductionPerTick,
  waterProductionPerTick,
} from "@/domain/production/production.js";
import {
  ENV_QUALITY_ALERT_THRESHOLD,
  environmentalQuality,
} from "@/domain/environment/environment.js";
import { housingCapacity } from "@/domain/population/population.js";
import { waterBalancePerTick } from "@/domain/water/water.js";
import { buildLogisticsMap, logisticsEfficiencyPercent } from "@/domain/logistics/logistics.js";
import { allRoadCells } from "@/domain/road/road.js";
import { isEligibleWorkplace } from "@/domain/jobs/jobs.js";
import { buildingActivity } from "@/domain/building/activity.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";

/**
 * Overlay state mapping (presentation logic, no Three.js here — pure and
 * unit-testable). Overlays tint buildings to expose a bottleneck.
 */

export type OverlayMode =
  | "none"
  | "staffing"
  | "causes"
  | "deposits"
  | "food"
  | "water"
  | "pollution"
  | "population"
  | "logistics";

export type OverlayTint = "ok" | "warn" | "off";

export interface OverlayCell {
  key: string;
  tint: OverlayTint;
}

/** Food balance the colony currently runs on (same math as the forecast). */
function foodBalance(state: GameState): number {
  const consumption = state.population * FOOD_PER_COLONIST_PER_TICK;
  return foodProductionPerTick(state) - consumption;
}

function tintOf(building: Building): string {
  return cellKey(building.x, building.y);
}

/**
 * Workplaces the roads do not reach (Step101, owner request 2026-11-24). The
 * alert stream already names the count, but the player had to read a sentence
 * and then find the building: these cells get a marker over the roof, so the
 * defect is visible where it is. This is the case that starved the shipped
 * scenarios for weeks — a farm that looks built and produces nothing.
 *
 * The rule is the assignment's own (`isEligibleWorkplace`), not a copy: an
 * active workplace with a job and no adjacent road. Sites under construction
 * and mothballed buildings are excluded — they are not producing for another
 * reason, and the cockpit already states which.
 */
/**
 * Why a post that exists is not producing — in the world, not in a sentence
 * (Step164). The verdict is the tick's own (`buildingActivity`), so the sign
 * over a roof cannot name a cause the simulation did not apply. Under-
 * construction sites and mothballed posts are excluded: the first is not built
 * yet, the second is the player's own act, and the panel already names both.
 *
 * A workplace with no road is included here (the always-on sign keeps its own
 * job); this mode is the one place all four fixable causes can be READ at once.
 */
export type CauseMark = "no_workers" | "insufficient_input" | "no_tools" | "disconnected";

interface CauseWarning {
  key: string;
  cause: CauseMark;
}

export function computeCauseWarnings(state: GameState): CauseWarning[] {
  const marks: CauseWarning[] = [];
  for (const building of Object.values(state.buildings)) {
    if (BUILDING_DEFINITIONS[building.type].jobCapacity <= 0) continue;
    const activity = buildingActivity(state, building);
    if (
      activity === "no_workers" ||
      activity === "insufficient_input" ||
      activity === "no_tools" ||
      activity === "disconnected"
    ) {
      marks.push({ key: cellKey(building.x, building.y), cause: activity });
    }
  }
  return marks;
}

export function computeAccessWarnings(state: GameState): string[] {
  const roadCells = allRoadCells(state.roads);
  return Object.values(state.buildings)
    .filter(
      (building) =>
        BUILDING_DEFINITIONS[building.type].jobCapacity > 0 &&
        isActive(building) &&
        !isEligibleWorkplace(building, roadCells),
    )
    .map((building) => cellKey(building.x, building.y));
}

/**
 * Overlay mapping per mode. Under-construction buildings never tint
 * (no data yet — same convention as staffing).
 * - staffing: workplaces by staffing state (ok staffed · warn idle · off mothballed)
 * - deposits: no building tints (deposit markers carry the data)
 * - food: farms show the colony food balance (ok ≥ 0 · warn < 0 · off not producing)
 * - water: wells show the colony water balance (ok ≥ 0 · warn < 0 · off not producing)
 * - pollution: emitters (workshop/quarry) show the environmental quality
 *   (ok clean ≥ threshold · warn dirty < threshold · off inactive);
 *   parks are ok while active, off when mothballed. Nothing else tints.
 * - population: residences show the housing growth gate
 *   (ok room to grow · warn housing full · off mothballed)
 */

export function computeOverlay(state: GameState, mode: OverlayMode): OverlayCell[] {
  if (mode === "none") return [];

  const cells: OverlayCell[] = [];
  switch (mode) {
    case "food": return computeFoodOverlay(state);
    case "water": return computeWaterOverlay(state);
    case "pollution": return computePollutionOverlay(state);
    case "population": return computePopulationOverlay(state);
    case "staffing": return computeStaffingOverlay(state);
    case "causes": return cells; // the signs over the roofs carry the cause
    case "logistics": return computeLogisticsOverlay(state);
    case "deposits": return cells; // deposit markers carry the data, not buildings
  }
}

function computeFoodOverlay(state: GameState): OverlayCell[] {
  const cells: OverlayCell[] = [];
  const balance = foodBalance(state);
  for (const building of Object.values(state.buildings)) {
    // Step152: a gathering hut feeds the colony exactly like a farm, so the
    // "who is feeding us" overlay cannot be blind until the first field.
    if (!isFoodPost(building.type) || building.status !== "operational") continue;
    if (!isActive(building) || !building.staffed) {
      cells.push({ key: tintOf(building), tint: "off" });
    } else {
      cells.push({ key: tintOf(building), tint: balance < 0 ? "warn" : "ok" });
    }
  }
  return cells;
}

/**
 * Logistics overlay (Step050): hubs (warehouses, Center) show ok; extraction
 * worksites show ok at full rate, warn decayed by distance, off inactive.
 */
function computeLogisticsOverlay(state: GameState): OverlayCell[] {
  const map = buildLogisticsMap(state);
  const cells: OverlayCell[] = [];
  for (const building of Object.values(state.buildings)) {
    const isHub = building.type === "warehouse" || building.type === "colonyCenter";
    const isWorksite = building.type === "lumberCamp" || building.type === "quarry";
    if (!isHub && !isWorksite) continue;
    if (building.status !== "operational" || !isActive(building)) {
      cells.push({ key: tintOf(building), tint: "off" });
      continue;
    }
    const eff = isHub ? 100 : logisticsEfficiencyPercent(state, building, map);
    cells.push({ key: tintOf(building), tint: eff >= 100 ? "ok" : "warn" });
  }
  return cells;
}

function computeWaterOverlay(state: GameState): OverlayCell[] {
  const cells: OverlayCell[] = [];
  // Same law as the growth gate and the stats panel (Step077 F12).
  const balance = waterBalancePerTick(waterProductionPerTick(state), state.population);
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "well" || building.status !== "operational") continue;
    if (!isActive(building) || !building.staffed) {
      cells.push({ key: tintOf(building), tint: "off" });
    } else {
      cells.push({ key: tintOf(building), tint: balance < 0 ? "warn" : "ok" });
    }
  }
  return cells;
}

function computePollutionOverlay(state: GameState): OverlayCell[] {
  const cells: OverlayCell[] = [];
  const dirty = environmentalQuality(state) < ENV_QUALITY_ALERT_THRESHOLD;
  for (const building of Object.values(state.buildings)) {
    if (building.status !== "operational") continue;
    if (building.type === "workshop" || building.type === "quarry") {
      cells.push({ key: tintOf(building), tint: isActive(building) ? (dirty ? "warn" : "ok") : "off" });
    } else if (building.type === "park") {
      cells.push({ key: tintOf(building), tint: isActive(building) ? "ok" : "off" });
    }
  }
  return cells;
}

function computePopulationOverlay(state: GameState): OverlayCell[] {
  const cells: OverlayCell[] = [];
  const capped = state.population >= housingCapacity(state);
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "residence" || building.status !== "operational") continue;
    cells.push({
      key: tintOf(building),
      tint: !isActive(building) ? "off" : capped ? "warn" : "ok",
    });
  }
  return cells;
}

function computeStaffingOverlay(state: GameState): OverlayCell[] {
  const cells: OverlayCell[] = [];
  for (const building of Object.values(state.buildings)) {
    const isWorkplace = building.type !== "residence" && building.type !== "colonyCenter";
    if (!isWorkplace) continue;
    if (!building.active) {
      cells.push({ key: tintOf(building), tint: "off" });
    } else if (building.status === "operational" && building.staffed) {
      cells.push({ key: tintOf(building), tint: "ok" });
    } else if (building.status === "operational") {
      cells.push({ key: tintOf(building), tint: "warn" });
    }
  }
  return cells;
}
