import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { buildingMaterialCost, buildingStoneCost } from "@/content/prices.js";
import { roadMoneyCostPerCell } from "@/content/roads.js";
import { cellKey, parseCellKey } from "@/domain/shared/cells.js";
import { isBlocked } from "@/domain/world/world.js";
import { hasDepositAt } from "@/domain/world/deposits.js";
import { allRoadCells } from "@/domain/road/road.js";
import { hasTech } from "@/domain/progression/progression.js";
import type { GameState } from "@/domain/simulation/state.js";

/** Placement validation is a pure domain check; deduction is atomic in the command layer. */

/**
 * The nearest free cell to an anchor, by Chebyshev ring then row-major order
 * (Step162, extracted from the day-0 composition so the algorithm has one
 * home). The caller owns what "free" means — the opening also asks for a free
 * orthogonal neighbour so its road has somewhere to go.
 *
 * Deterministic by construction: the scan is total and the tie-break is
 * explicit, so the same board always yields the same cell.
 */
export function spiralSpot(request: {
  width: number;
  height: number;
  anchor: { x: number; y: number };
  isFree(x: number, y: number): boolean;
}): { x: number; y: number } | null {
  let best: { x: number; y: number; ring: number; order: number } | null = null;
  for (let y = 0; y < request.height; y++) {
    for (let x = 0; x < request.width; x++) {
      if (!request.isFree(x, y)) continue;
      const ring = Math.max(
        Math.abs(x - request.anchor.x),
        Math.abs(y - request.anchor.y),
      );
      const order = y * request.width + x;
      if (!best || ring < best.ring || (ring === best.ring && order < best.order)) {
        best = { x, y, ring, order };
      }
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

export type PlacementValidation =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "unknownBuildingType"
        | "outOfBounds"
        | "blockedCell"
        | "occupied"
        | "depositBlocked"
        | "colonyCenterExists"
        | "ageLocked"
        | "techLocked"
        | "insufficientMoney"
        | "insufficientWater"
        | "insufficientWood"
        | "insufficientPlanks"
        | "insufficientStone";
    };

type PlacementRefusal = Extract<PlacementValidation, { ok: false }>["reason"];

/**
 * Le SOL : bordures, obstacle, gisement, occupation (Step170, extrait de
 * `validatePlacement` : 79 lignes lisaient quatre règles à la fois).
 *
 * L'ordre est celui de la loi d'origine — bordures, obstacle, gisement, puis
 * occupation — parce que c'est le message que le joueur reçoit quand deux
 * refus s'appliquent, et que des tests le pinent.
 */
function siteRefusal(state: GameState, x: number, y: number): PlacementRefusal | null {
  if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) {
    return "outOfBounds";
  }
  if (isBlocked(state.world, x, y)) return "blockedCell";
  // A building must never overwrite a world feature: a camp on its own
  // deposit could never extract.
  if (
    hasDepositAt(state.woodDeposits, x, y) ||
    hasDepositAt(state.stoneDeposits, x, y) ||
    hasDepositAt(state.foodDeposits, x, y)
  ) {
    return "depositBlocked";
  }
  if (Object.values(state.buildings).some((b) => b.x === x && b.y === y)) {
    return "occupied";
  }
  if (allRoadCells(state.roads).has(cellKey(x, y))) return "occupied";
  return null;
}

/**
 * La BOURSE : argent, eau, puis les trois matériaux dans l'ordre du catalogue.
 *
 * Timber is the Age-1 currency (2026-12-04): checked like every other
 * material, on the stock, never masked by the same-tick camp output. From
 * Age 2 the light buildings switch to planks (`buildingMaterialCost`), so
 * this check reads the price of the CURRENT age — never the catalogue's
 * Age-1 column, which the charge no longer follows.
 */
function affordabilityRefusal(
  state: GameState,
  type: BuildingType,
  definition: (typeof BUILDING_DEFINITIONS)[BuildingType],
): PlacementRefusal | null {
  if (state.resources.money < definition.moneyCost) return "insufficientMoney";
  if (state.resources.water < definition.waterCost) return "insufficientWater";
  const material = buildingMaterialCost(type, state.age);
  if (state.resources.wood < material.wood) return "insufficientWood";
  // Planks are never masked by same-tick revenue: direct stock check
  // (mirrors the Water rule, Step006).
  if (state.resources.planks < material.planks) return "insufficientPlanks";
  // Stone mirrors the plank rule: a direct stock check, never masked by the
  // same-tick quarry output (D3, 2026-11-20).
  if (state.resources.stone < buildingStoneCost(type, state.age)) return "insufficientStone";
  return null;
}

export function validatePlacement(
  state: GameState,
  type: string,
  x: number,
  y: number,
): PlacementValidation {
  const definition = BUILDING_DEFINITIONS[type as BuildingType];
  if (!definition) return { ok: false, reason: "unknownBuildingType" };

  // The anchor is free and player-placed exactly once (Step167). The law used
  // to refuse it outright ("day-0 bootstrap"); the village start needs it, and
  // the empty save needs a way back. Refusing the SECOND one is the part that
  // stays: one anchor per colony, and the read-only protections
  // (`anchorProtected`) still guard it once it stands.
  if (type === "colonyCenter") {
    const alreadyStanding = Object.values(state.buildings).some(
      (building) => building.type === "colonyCenter",
    );
    if (alreadyStanding) return { ok: false, reason: "colonyCenterExists" };
  }

  // Age-gated buildings (requiredAge on the content entry).
  if ((definition.requiredAge ?? 1) > state.age) {
    return { ok: false, reason: "ageLocked" };
  }

  // Tech-gated buildings (requiresTech on the content entry, Step179). Checked
  // AFTER the age: a technology of a later age must read as "age", not as
  // "tech", or the player would be sent to a research list that cannot sell
  // it yet. Checked BEFORE the site and the price, like every gate: the cell
  // and the purse are not the reason.
  if (definition.requiresTech !== undefined && !hasTech(state, definition.requiresTech)) {
    return { ok: false, reason: "techLocked" };
  }

  const site = siteRefusal(state, x, y);
  if (site !== null) return { ok: false, reason: site };

  const cost = affordabilityRefusal(state, type as BuildingType, definition);
  if (cost !== null) return { ok: false, reason: cost };

  return { ok: true };
}

export type RoadValidation =
  | { ok: true }
  | {
      ok: false;
      reason: "outOfBounds" | "blockedCell" | "occupied" | "insufficientMoney" | "emptyPath";
    };

export function validateRoads(state: GameState, cells: readonly string[]): RoadValidation {
  if (cells.length === 0) return { ok: false, reason: "emptyPath" };

  const occupiedRoads = allRoadCells(state.roads);
  const seen = new Set<string>();
  for (const key of cells) {
    if (seen.has(key)) continue;
    seen.add(key);
    const { x, y } = parseCellKey(key);
    if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) {
      return { ok: false, reason: "outOfBounds" };
    }
    if (isBlocked(state.world, x, y)) return { ok: false, reason: "blockedCell" };
    if (occupiedRoads.has(key)) return { ok: false, reason: "occupied" };
    for (const building of Object.values(state.buildings)) {
      if (building.x === x && building.y === y) return { ok: false, reason: "occupied" };
    }
  }

  const uniqueCount = seen.size;
  // Tier1: same constant as the charge in commands.ts — validation and
  // deduction can no longer drift apart.
  if (state.resources.money < uniqueCount * roadMoneyCostPerCell(state)) {
    return { ok: false, reason: "insufficientMoney" };
  }
  return { ok: true };
}

/** Removal validation (MVP "removal" scope; no refund policy). */

export type RemovalValidation =
  | { ok: true }
  | { ok: false; reason: "unknownBuilding" | "anchorProtected" };

export function validateRemoval(state: GameState, id: string): RemovalValidation {
  const building = state.buildings[id];
  if (!building) return { ok: false, reason: "unknownBuilding" };
  // The Colony Center is the day-0 anti-self-lock anchor and must never be
  // removable (Step004 protection).
  if (building.type === "colonyCenter") return { ok: false, reason: "anchorProtected" };
  return { ok: true };
}

/** Mothball activation validation (Step009). The anchor is always active. */
export type ActivationValidation =
  | { ok: true }
  | { ok: false; reason: "unknownBuilding" | "anchorProtected" };

export function validateSetActivation(
  state: GameState,
  id: string,
): ActivationValidation {
  const building = state.buildings[id];
  if (!building) return { ok: false, reason: "unknownBuilding" };
  // Billing/protecting the recovery capability was settled in Step004:
  // the Colony Center is always active and can never be mothballed.
  if (building.type === "colonyCenter") return { ok: false, reason: "anchorProtected" };
  return { ok: true };
}

export type RoadRemovalValidation =
  | { ok: true }
  | { ok: false; reason: "emptyPath" | "unknownRoadCell" };

export function validateRoadRemoval(state: GameState, cells: readonly string[]): RoadRemovalValidation {
  if (cells.length === 0) return { ok: false, reason: "emptyPath" };
  const roadCells = allRoadCells(state.roads);
  for (const key of new Set(cells)) {
    if (!roadCells.has(key)) return { ok: false, reason: "unknownRoadCell" };
  }
  return { ok: true };
}
