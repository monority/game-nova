import {
  BUILDING_DEFINITIONS,
  RESIDENCE_STARTING_LEVEL,
  maxResidenceLevel,
  type BuildingType,
} from "@/content/buildings.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { cellKey, parseCellKey } from "@/domain/shared/cells.js";
import type { Building, BuildingStatus } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import type { Deposits } from "@/domain/world/deposits.js";
import { createWorld, inBounds, isBlocked } from "@/domain/world/world.js";
import { POLLUTION_MAX } from "@/domain/environment/environment.js";
import {
  WATER_DEPARTURE_INTERVAL_TICKS,
  WATER_PRESSURE_MAX,
} from "@/domain/water/water.js";
import {
  EVENT_FREQUENCIES,
  EVENT_KINDS,
  type ActiveEvent,
  type EventFrequency,
} from "@/domain/events/events.js";
import type { GameState } from "@/domain/simulation/state.js";
import type { ResourceStock } from "@/domain/resource/resource.js";
import type { WorldConfig } from "@/domain/world/world.js";
import {
  MAX_SAVE_CELLS,
  MAX_SAVE_EVENTS,
  MIGRATABLE_SAVE_VERSION,
  SAVE_VERSION,
  SaveValidationError,
} from "./save-format.js";
import {
  expectBoolean,
  expectCellKeyArray,
  expectDepositSeeds,
  expectDeposits,
  expectNonNegativeInt,
  expectNonNegativeNumber,
  expectPositiveInt,
  expectString,
  isRecord,
} from "./save-guards.js";
import { migrateToCurrent } from "./save-migrations.js";

/**
 * The loader (Step097 split into four modules, no behaviour change):
 *
 * - `save-format.ts` — the format, its version, the writer;
 * - `save-guards.ts` — the strict shape vocabulary;
 * - `save-migrations.ts` — the value-preserving chain from v13 to the format;
 * - this file — the parse itself, which is the only place that decides what a
 *   valid colony IS.
 *
 * This file stays the folder's public face (same exports as before the split),
 * so no caller and no test had to move.
 */

export {
  MAX_SAVE_CELLS,
  MAX_SAVE_EVENTS,
  MIGRATABLE_SAVE_VERSION,
  SAVE_STORAGE_KEY,
  SAVE_VERSION,
  SaveValidationError,
  saveToString,
  serialize,
  type SaveDocument,
} from "./save-format.js";

export function parseSave(input: unknown): GameState {
  if (!isRecord(input)) throw new SaveValidationError("save is not an object");
  const version = input.formatVersion;
  if (typeof version !== "number" || !Number.isFinite(version)) {
    throw new SaveValidationError(`unsupported save version: ${String(version)}`);
  }
  if (version < MIGRATABLE_SAVE_VERSION || version > SAVE_VERSION) {
    throw new SaveValidationError(
      `unsupported save version: ${String(version)} (expected ${SAVE_VERSION}, migratable from ${MIGRATABLE_SAVE_VERSION})`,
    );
  }
  // sequential migration chain: v13 -> ... -> v21 -> v22
  const doc = migrateToCurrent(input);

  const world = readWorld(doc);
  const generated = world.generated;
  const bounds = { width: world.config.width, height: world.config.height };
  const woodDeposits = world.woodDeposits;
  const stoneDeposits = world.stoneDeposits;

  const resources = doc.resources;
  if (!isRecord(resources)) throw new SaveValidationError("save.resources missing");
  const stock: ResourceStock = {
    food: expectNonNegativeNumber(resources.food, "resources.food"),
    water: expectNonNegativeNumber(resources.water, "resources.water"),
    money: expectNonNegativeNumber(resources.money, "resources.money"),
    wood: expectNonNegativeNumber(resources.wood, "resources.wood"),
    stone: expectNonNegativeNumber(resources.stone, "resources.stone"),
    planks: expectNonNegativeNumber(resources.planks, "resources.planks"),
    // v23 (D7, 2026-11-21): absent in older saves, where nothing wore out.
    tools:
      resources.tools === undefined
        ? 0
        : expectNonNegativeNumber(resources.tools, "resources.tools"),
  };

  // Food conservation (Step067): the carry is a fraction of a unit. Values at
  // or above 1 would mean a whole unit was already spoiled, so they are
  // corrupt data, not plausible state — reject instead of normalizing.
  const foodSpoilCarry = expectNonNegativeNumber(doc.foodSpoilCarry, "foodSpoilCarry");
  if (foodSpoilCarry >= 1) {
    throw new SaveValidationError("save.foodSpoilCarry must be < 1");
  }

  if (!Array.isArray(doc.buildings)) {
    throw new SaveValidationError("save.buildings must be an array");
  }
  const buildings: Record<string, Building> = {};
  for (const raw of doc.buildings) {
    if (!isRecord(raw)) throw new SaveValidationError("building must be an object");
    const id = expectString(raw.id, "building.id");
    const type = expectString(raw.type, "building.type") as BuildingType;
    if (!BUILDING_DEFINITIONS[type]) {
      throw new SaveValidationError(`unknown building type: ${type}`);
    }
    if (buildings[id]) throw new SaveValidationError(`duplicate building id: ${id}`);
    const status = expectString(raw.status, "building.status") as BuildingStatus;
    if (status !== "underConstruction" && status !== "operational") {
      throw new SaveValidationError(`invalid building status: ${status}`);
    }
    const x = expectNonNegativeInt(raw.x, "building.x");
    const y = expectNonNegativeInt(raw.y, "building.y");
    if (!inBounds(x, y, bounds)) {
      throw new SaveValidationError(`building ${id} is out of bounds: ${x},${y}`);
    }
    const constructionTicksLeft = expectNonNegativeInt(
      raw.constructionTicksLeft,
      "building.constructionTicksLeft",
    );
    if (status === "operational" && constructionTicksLeft !== 0) {
      throw new SaveValidationError(`operational building ${id} has construction time left`);
    }
    if (status === "underConstruction" && constructionTicksLeft === 0) {
      throw new SaveValidationError(`building ${id} is under construction with no time left`);
    }
    // v24 (Step104): the residence level. Absent in v23 and older, where every
    // house was level 1 — that is exactly what the default says, so the load
    // is value-preserving. The field is meaningless on other types, and a save
    // claiming otherwise is corrupt data rather than a house with two lives.
    const level =
      raw.level === undefined
        ? RESIDENCE_STARTING_LEVEL
        : expectPositiveInt(raw.level, "building.level");
    if (type !== "residence" && level !== RESIDENCE_STARTING_LEVEL) {
      throw new SaveValidationError(`building ${id} is a ${type} with level ${level}`);
    }
    if (level > maxResidenceLevel()) {
      throw new SaveValidationError(`building ${id} has an unknown residence level: ${level}`);
    }
    buildings[id] = {
      id,
      type,
      x,
      y,
      status,
      constructionTicksLeft,
      staffed: expectBoolean(raw.staffed, "building.staffed"),
      active: expectBoolean(raw.active, "building.active"),
      level,
    };
  }
  if (!buildings["colony-center"]) {
    throw new SaveValidationError("save is missing the Colony Center anchor");
  }
  // Cell layout must be physically consistent: no two buildings share a
  // cell, and no building overwrites terrain or a finite deposit.
  const buildingCells = new Set<string>();
  for (const building of Object.values(buildings)) {
    const key = cellKey(building.x, building.y);
    if (buildingCells.has(key)) {
      throw new SaveValidationError(`two buildings occupy the same cell: ${key}`);
    }
    buildingCells.add(key);
    if (isBlocked(generated, building.x, building.y)) {
      throw new SaveValidationError(`building ${building.id} sits on a blocked cell: ${key}`);
    }
    if (woodDeposits[key] || stoneDeposits[key]) {
      throw new SaveValidationError(`building ${building.id} sits on a deposit: ${key}`);
    }
  }

  if (!Array.isArray(doc.roads)) throw new SaveValidationError("save.roads must be an array");
  const roads: Record<string, Road> = {};
  const roadCells = new Set<string>();
  for (const raw of doc.roads) {
    if (!isRecord(raw)) throw new SaveValidationError("road must be an object");
    const id = expectString(raw.id, "road.id");
    if (roads[id]) throw new SaveValidationError(`duplicate road id: ${id}`);
    const cells = expectCellKeyArray(raw.cells, "road.cells");
    if (cells.length === 0) throw new SaveValidationError(`road ${id} has no cells`);
    for (const key of cells) {
      const { x, y } = parseCellKey(key);
      if (!inBounds(x, y, bounds)) {
        throw new SaveValidationError(`road ${id} cell is out of bounds: ${key}`);
      }
      if (isBlocked(generated, x, y)) {
        throw new SaveValidationError(`road ${id} crosses a blocked cell: ${key}`);
      }
      if (buildingCells.has(key)) {
        throw new SaveValidationError(`road ${id} overlaps a building at ${key}`);
      }
      if (roadCells.has(key)) throw new SaveValidationError(`duplicate road cell: ${key}`);
      roadCells.add(key);
    }
    roads[id] = { id, cells };
  }

  const population = expectNonNegativeInt(doc.population, "population");
  const tick = expectNonNegativeInt(doc.tick, "tick");
  const buildingCounter = expectPositiveInt(doc.buildingCounter, "buildingCounter");
  const roadCounter = expectPositiveInt(doc.roadCounter, "roadCounter");

  const pollution = expectNonNegativeNumber(doc.pollution, "pollution");
  // Hydric pressure (Step078): a bounded integer — a float, a negative value
  // or anything above the ceiling is corrupt data, never plausible state.
  const waterPressure = expectNonNegativeInt(doc.waterPressure, "save.waterPressure");
  if (waterPressure > WATER_PRESSURE_MAX) {
    throw new SaveValidationError(
      `waterPressure must be <= ${WATER_PRESSURE_MAX}`,
    );
  }
  // Critical-tick counter (Step081): a bounded integer. A value it can never
  // hold is corrupt data, not a plausible crisis.
  const waterCrisisTicks = expectNonNegativeInt(doc.waterCrisisTicks, "save.waterCrisisTicks");
  if (waterCrisisTicks > WATER_DEPARTURE_INTERVAL_TICKS) {
    throw new SaveValidationError(
      `waterCrisisTicks must be <= ${WATER_DEPARTURE_INTERVAL_TICKS}`,
    );
  }
  // Reserve latch (Step082b): a pure boolean. Anything else is corrupt data,
  // never a plausible staffing decision.
  const waterReserveLatched = expectBoolean(doc.waterReserveLatched, "save.waterReserveLatched");
  // Tier1: the domain documents pollution as a 0–100 stock
  // (domain/environment/environment.ts); reject out-of-range saves.
  if (pollution > POLLUTION_MAX) {
    throw new SaveValidationError(`pollution must be <= ${POLLUTION_MAX}`);
  }
  const age = expectPositiveInt(doc.age, "age");
  if (!Array.isArray(doc.researchedTechs)) {
    throw new SaveValidationError("save.researchedTechs must be an array");
  }
  const researchedTechs: string[] = [];
  for (const techId of doc.researchedTechs) {
    if (typeof techId !== "string") {
      throw new SaveValidationError("researchedTechs entries must be strings");
    }
    if (!TECH_DEFINITIONS[techId]) {
      throw new SaveValidationError(`unknown tech: ${techId}`);
    }
    if (researchedTechs.includes(techId)) {
      throw new SaveValidationError(`duplicate tech: ${techId}`);
    }
    researchedTechs.push(techId);
  }

  // Controlled events (Step047): strict shape — unknown kinds/frequencies
  // are corrupt data, never plausible state.
  if (!Array.isArray(doc.events)) throw new SaveValidationError("save.events must be an array");
  if (doc.events.length > MAX_SAVE_EVENTS) {
    throw new SaveValidationError(
      `save.events holds ${doc.events.length} events, more than the ${MAX_SAVE_EVENTS} a colony can carry`,
    );
  }
  const events: ActiveEvent[] = [];
  for (const raw of doc.events) {
    if (!isRecord(raw)) throw new SaveValidationError("event must be an object");
    const kind = expectString(raw.kind, "event.kind");
    if (!EVENT_KINDS.includes(kind as never)) {
      throw new SaveValidationError(`unknown event kind: ${kind}`);
    }
    const ticksLeft = expectNonNegativeInt(raw.ticksLeft, "event.ticksLeft");
    if (ticksLeft < 1) throw new SaveValidationError("event.ticksLeft must be >= 1");
    events.push({ kind: kind as ActiveEvent["kind"], ticksLeft });
  }
  const eventsEnabled = expectBoolean(doc.eventsEnabled, "save.eventsEnabled");
  const eventFrequency = expectString(doc.eventFrequency, "save.eventFrequency");
  if (!EVENT_FREQUENCIES.includes(eventFrequency as never)) {
    throw new SaveValidationError(`unknown event frequency: ${eventFrequency}`);
  }
  const eventsDrawn = expectNonNegativeInt(doc.eventsDrawn, "save.eventsDrawn");
  const nextEventTick = expectNonNegativeInt(doc.nextEventTick, "save.nextEventTick");
  // v23 (D7, 2026-11-21): wear ships ON (from Age 2), so a save written before
  // the flag existed adopts the shipped law instead of freezing a law the game
  // no longer plays. Age 1 is unaffected either way — the bill starts at 2.
  const wearEnabled = doc.wearEnabled === undefined ? true : expectBoolean(doc.wearEnabled, "save.wearEnabled");

  return {
    world: generated,
    worldConfig: world.config,
    tick,
    resources: stock,
    foodSpoilCarry,
    population,
    buildings,
    roads,
    woodDeposits,
    stoneDeposits,
    pollution,
    waterPressure,
    waterCrisisTicks,
    waterReserveLatched,
    age,
    researchedTechs,
    buildingCounter,
    roadCounter,
    events,
    eventsEnabled,
    eventFrequency: eventFrequency as EventFrequency,
    eventsDrawn,
    nextEventTick,
    wearEnabled,
    // Derived every tick by the wear phase; a reload recomputes it.
    restingWorkplaces: {},
  };
}

/**
 * The world half of a save: terrain is REGENERATED from the configuration
 * (ADR-005), so the config and every deposit cell must be consistent with the
 * map before any colony field is read. Extracted verbatim (Step097) — the
 * loader below is now a readable sequence: world, then stock, then the grid,
 * then the counters.
 */
function readWorld(doc: Record<string, unknown>): {
  config: WorldConfig;
  generated: ReturnType<typeof createWorld>;
  woodDeposits: Deposits;
  stoneDeposits: Deposits;
} {
  const world = doc.world;
  if (!isRecord(world)) throw new SaveValidationError("save.world missing");
  const width = expectPositiveInt(world.width, "world.width");
  const height = expectPositiveInt(world.height, "world.height");
  if (width * height > MAX_SAVE_CELLS) {
    throw new SaveValidationError(
      `world is too large: ${width}×${height} exceeds ${MAX_SAVE_CELLS} cells`,
    );
  }
  const blockedCells = expectCellKeyArray(world.blockedCells, "world.blockedCells");
  if (blockedCells.length > width * height) {
    throw new SaveValidationError(
      `world.blockedCells holds ${blockedCells.length} entries, more than the ${width * height} cells the world has`,
    );
  }
  const woodSeeds = expectDepositSeeds(world.woodDeposits, "world.woodDeposits");
  const stoneSeeds = expectDepositSeeds(world.stoneDeposits, "world.stoneDeposits");
  const bounds = { width, height };
  // Terrain and deposits are regenerated from the config: their cells must
  // lie inside the world the save describes.
  for (const key of blockedCells) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(x, y, bounds)) {
      throw new SaveValidationError(`world.blockedCells is out of bounds: ${key}`);
    }
  }
  for (const seed of [...woodSeeds, ...stoneSeeds]) {
    if (!inBounds(seed.x, seed.y, bounds)) {
      throw new SaveValidationError(`world deposit is out of bounds: ${seed.x},${seed.y}`);
    }
  }
  const config: WorldConfig = {
    seed: expectString(world.seed, "world.seed"),
    width,
    height,
    blockedCells,
    woodDeposits: woodSeeds,
    stoneDeposits: stoneSeeds,
  };
  const generated = createWorld(config); // deterministic regeneration (ADR-005)

  const deposits = doc.deposits;
  if (!isRecord(deposits)) throw new SaveValidationError("save.deposits missing");
  const woodDeposits = expectDeposits(deposits.wood, "deposits.wood");
  const stoneDeposits = expectDeposits(deposits.stone, "deposits.stone");
  for (const [field, record] of [
    ["wood", woodDeposits],
    ["stone", stoneDeposits],
  ] as const) {
    for (const key of Object.keys(record)) {
      const { x, y } = parseCellKey(key);
      if (!inBounds(x, y, bounds)) {
        throw new SaveValidationError(`deposits.${field} has an out-of-bounds cell: ${key}`);
      }
    }
  }

  return { config, generated, woodDeposits, stoneDeposits };
}

export function parseSaveString(text: string): GameState {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    throw new SaveValidationError("save is not valid JSON");
  }
  return parseSave(document);
}
