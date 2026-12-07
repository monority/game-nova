import {
  BUILDING_DEFINITIONS,
  buildingMaterialCost,
  roadMoneyCostPerCell,
  type BuildingType,
} from "@/content/buildings.js";
import { validatePlacement, validateRoads, validateRemoval, validateRoadRemoval, validateSetActivation, type PlacementValidation, type RoadValidation, type RemovalValidation, type RoadRemovalValidation, type ActivationValidation } from "@/domain/building/placement.js";
import { createBuilding } from "@/domain/building/building.js";
import { createRoad } from "@/domain/road/road.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import {
  deductMoney,
  deductPlanks,
  deductStone,
  deductTools,
  deductWater,
  deductWood,
} from "@/domain/resource/resource.js";
import { validateResidenceUpgrade } from "@/domain/building/residence.js";
import { canAdvanceAge, hasTech } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { maxAge } from "@/content/progression.js";
import type { EventFrequency } from "@/domain/events/events.js";
import type { GameState } from "./state.js";

/**
 * Explicit command layer (docs/DATA-CONTRACTS.md §4).
 * Validation precedes mutation; deduction is atomic per command.
 * Same-tick revenue has already landed before commands execute
 * (established money-model contract), so affordability is a direct check.
 */

export type Command =
  | { kind: "placeBuilding"; type: BuildingType; x: number; y: number }
  | { kind: "placeRoads"; cells: readonly string[] }
  | { kind: "removeBuilding"; id: string }
  | { kind: "removeRoads"; cells: readonly string[] }
  | { kind: "setBuildingActive"; id: string; active: boolean }
  | { kind: "upgradeResidence"; id: string }
  | { kind: "researchTech"; techId: string }
  | { kind: "advanceAge" }
  | { kind: "configureEvents"; enabled: boolean; frequency: EventFrequency };

type CommandResult =
  | { ok: true }
  | { ok: false; reason: string };

export function applyCommand(state: GameState, command: Command): CommandResult {
  switch (command.kind) {
    case "placeBuilding":
      return applyPlaceBuilding(state, command.type, command.x, command.y);
    case "placeRoads":
      return applyPlaceRoads(state, command.cells);
    case "removeBuilding":
      return applyRemoveBuilding(state, command.id);
    case "removeRoads":
      return applyRemoveRoads(state, command.cells);
    case "setBuildingActive":
      return applySetBuildingActive(state, command.id, command.active);
    case "upgradeResidence":
      return applyUpgradeResidence(state, command.id);
    case "researchTech":
      return applyResearchTech(state, command.techId);
    case "advanceAge":
      return applyAdvanceAge(state);
    case "configureEvents":
      return applyConfigureEvents(state, command.enabled, command.frequency);
  }
}

function applyPlaceBuilding(
  state: GameState,
  type: BuildingType,
  x: number,
  y: number,
): CommandResult {
  const validation: PlacementValidation = validatePlacement(state, type, x, y);
  if (!validation.ok) return validation;

  const definition = BUILDING_DEFINITIONS[type];
  // The material price of the CURRENT age (Age 1 timber, Age 2 planks for the
  // light buildings): the same helper validation checked, so the two cannot
  // drift apart.
  const material = buildingMaterialCost(type, state.age);
  // Tier1: route every deduction through the resource helpers (atomic,
  // clamped >= 0) — validation already guaranteed full funds, so the
  // taken amounts equal the costs exactly as before.
  deductMoney(state.resources, definition.moneyCost);
  deductWater(state.resources, definition.waterCost);
  deductWood(state.resources, material.wood);
  deductPlanks(state.resources, material.planks); // atomic, clamped >= 0
  deductStone(state.resources, definition.stoneCost); // atomic, clamped >= 0

  const id = `building-${state.buildingCounter}`;
  state.buildingCounter += 1;
  state.buildings[id] = createBuilding(id, type, x, y);
  return { ok: true };
}

/**
 * Buy the next rung of a house (Step104). Same contract as placement: the
 * validation runs first, then the stores are deducted atomically, then the
 * level moves. An upgrade is instant — the two-tick wait belongs to the
 * building, not to the materials already on site.
 */
function applyUpgradeResidence(state: GameState, id: string): CommandResult {
  const building = state.buildings[id];
  if (!building) return { ok: false, reason: "unknownBuilding" };
  const validation = validateResidenceUpgrade(state, id);
  if (!validation.ok) return validation;
  const { next } = validation;
  deductPlanks(state.resources, next.plankCost);
  deductStone(state.resources, next.stoneCost);
  deductTools(state.resources, next.toolCost);
  building.level = next.level;
  return { ok: true };
}

function applyPlaceRoads(state: GameState, cells: readonly string[]): CommandResult {
  const validation: RoadValidation = validateRoads(state, cells);
  if (!validation.ok) return validation;

  const unique = [...new Set(cells)].sort((a, b) => {
    const pa = parseCellKey(a);
    const pb = parseCellKey(b);
    return pa.y - pb.y || pa.x - pb.x;
  });

  // Age 1 lays paths, Age 2 paves them: money does not exist before Age 2, so
  // a stone-age road cannot be bought (owner, 2026-12-04).
  deductMoney(state.resources, unique.length * roadMoneyCostPerCell(state));

  const id = `road-${state.roadCounter}`;
  state.roadCounter += 1;
  state.roads[id] = createRoad(id, unique);
  return { ok: true };
}

/** Removal is free (no refund policy): relief comes from stopped maintenance. */
function applyRemoveBuilding(state: GameState, id: string): CommandResult {
  const validation: RemovalValidation = validateRemoval(state, id);
  if (!validation.ok) return validation;
  delete state.buildings[id];
  return { ok: true };
}

function applyRemoveRoads(state: GameState, cells: readonly string[]): CommandResult {
  const validation: RoadRemovalValidation = validateRoadRemoval(state, cells);
  if (!validation.ok) return validation;

  for (const key of new Set(cells)) {
    for (const [roadId, road] of Object.entries(state.roads)) {
      if (!road.cells.includes(key)) continue;
      road.cells = road.cells.filter((c) => c !== key);
      if (road.cells.length === 0) delete state.roads[roadId];
      break;
    }
  }
  return { ok: true };
}

/**
 * Mothball toggle (Step009). The flag flips immediately; all economic
 * effects (maintenance relief, lost output) land at the next simulation
 * tick's phases — no same-tick exploit. Reactivation is free; the cost is
 * the lost output during inactivity.
 */
function applySetBuildingActive(state: GameState, id: string, active: boolean): CommandResult {
  const validation: ActivationValidation = validateSetActivation(state, id);
  if (!validation.ok) return validation;
  const building = state.buildings[id];
  if (!building) return { ok: false, reason: "unknownBuilding" };
  building.active = active;
  if (!active) building.staffed = false; // production reads active anyway; keep flags honest
  return { ok: true };
}

/**
 * Research a technology: age-gated, one-shot, paid from the treasury — except
 * in Age 1, where money does not exist and the lever is bought with timber
 * (`woodCost` in the catalogue, owner 2026-12-04).
 */
function applyResearchTech(state: GameState, techId: string): CommandResult {
  const definition = TECH_DEFINITIONS[techId];
  if (!definition) return { ok: false, reason: "unknownTech" };
  // Out of the shipped catalogue (D1): refusing here, not only in the UI list,
  // keeps a harness or a stale client from buying what the player cannot see.
  if (definition.shipped === false) return { ok: false, reason: "techNotAvailable" };
  if (definition.age > state.age) return { ok: false, reason: "techRequiresLaterAge" };
  if (hasTech(state, techId)) return { ok: false, reason: "alreadyResearched" };
  if (state.resources.wood < definition.woodCost) {
    return { ok: false, reason: "insufficientWood" };
  }
  if (state.resources.money < definition.cost) {
    return { ok: false, reason: "insufficientMoney" };
  }
  deductWood(state.resources, definition.woodCost);
  deductMoney(state.resources, definition.cost);
  state.researchedTechs.push(techId);
  return { ok: true };
}

/** Advance to the next age: requires the full milestone set of the current age. */
function applyAdvanceAge(state: GameState): CommandResult {
  // Refused before the milestone check, so the last age reports its real
  // reason instead of pretending a set is incomplete (Step153).
  if (state.age >= maxAge()) return { ok: false, reason: "maxAgeReached" };
  if (!canAdvanceAge(state)) return { ok: false, reason: "milestonesIncomplete" };
  state.age += 1;
  // The new age's baseline is the colony that crossed the door (Step158, lot
  // C): the end-of-age bilan reads "colons gardés" against it.
  state.ageStartPopulation = state.population;
  return { ok: true };
}

/**
 * Events configuration (Step047). Disabling also clears active events:
 * config off means no events, deterministically. Enabling spawns the
 * first event on the next resolution (nextEventTick 0), then the
 * frequency cursor governs recurrence.
 */
function applyConfigureEvents(
  state: GameState,
  enabled: boolean,
  frequency: EventFrequency,
): CommandResult {
  state.eventsEnabled = enabled;
  state.eventFrequency = frequency;
  if (!enabled) state.events = [];
  return { ok: true };
}
