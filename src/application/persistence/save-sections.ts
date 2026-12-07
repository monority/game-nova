/**
 * Les lecteurs de section d'une sauvegarde : chacun répond à une seule
 * question — « ce morceau du document décrit-il une colonie plausible ? ».
 *
 * Extrait de `save.ts` le 2026-12-05, où `parseSave` faisait 257 lignes de
 * validations enchaînées. La couture suit le DOCUMENT, pas la longueur : le
 * monde, les ressources, la grille, les compteurs, l'environnement, les
 * technologies, les événements, l'usure. `save.ts` garde ce qui doit rester à un
 * seul endroit — l'ordre des vérifications et l'assemblage de l'état, c'est-à-
 * dire la seule décision « qu'est-ce qu'une colonie valide ».
 *
 * Aucun comportement n'a changé : les messages, leur ordre et les valeurs par
 * défaut sont ceux du loader d'avant la découpe, et la suite de persistance
 * (aller-retour complet + sauvegardes corrompues) le prouve.
 */
import {
  BUILDING_DEFINITIONS,
  RESIDENCE_STARTING_LEVEL,
  maxResidenceLevel,
  type BuildingType,
} from "@/content/buildings.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { maxAge } from "@/content/progression.js";
import { cellKey, parseCellKey } from "@/domain/shared/cells.js";
import type { Building, BuildingStatus } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import { normalizeDeposits, type Deposits } from "@/domain/world/deposits.js";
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
import type { ResourceStock } from "@/domain/resource/resource.js";
import type { WorldConfig } from "@/domain/world/world.js";
import {
  MAX_SAVE_CELLS,
  MAX_SAVE_EVENTS,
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

/** Le monde regénéré et ses gisements, lus AVANT tout champ de colonie. */
interface WorldParts {
  config: WorldConfig;
  generated: ReturnType<typeof createWorld>;
  woodDeposits: Deposits;
  stoneDeposits: Deposits;
  foodDeposits: Deposits;
}

/** Les trois tables de gisements, pour les contrôles de cellule. */
type DepositTables = Pick<WorldParts, "woodDeposits" | "stoneDeposits" | "foodDeposits">;

/**
 * The world half of a save: terrain is REGENERATED from the configuration
 * (ADR-005), so the config and every deposit cell must be consistent with the
 * map before any colony field is read. Extracted verbatim (Step097) — the
 * loader below is now a readable sequence: world, then stock, then the grid,
 * then the counters.
 */
export function readWorld(doc: Record<string, unknown>): WorldParts {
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
  // Step152: absent before v25, where no ground existed — an empty list is the
  // value-preserving answer, not a corrupt save.
  const foodSeeds = expectDepositSeeds(world.foodDeposits ?? [], "world.foodDeposits");
  const bounds = { width, height };
  // Terrain and deposits are regenerated from the config: their cells must
  // lie inside the world the save describes.
  for (const key of blockedCells) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(x, y, bounds)) {
      throw new SaveValidationError(`world.blockedCells is out of bounds: ${key}`);
    }
  }
  for (const seed of [...woodSeeds, ...stoneSeeds, ...foodSeeds]) {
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
    foodDeposits: foodSeeds,
  };
  const generated = createWorld(config); // deterministic regeneration (ADR-005)

  const deposits = doc.deposits;
  if (!isRecord(deposits)) throw new SaveValidationError("save.deposits missing");
  const woodDeposits = expectDeposits(deposits.wood, "deposits.wood");
  const stoneDeposits = expectDeposits(deposits.stone, "deposits.stone");
  // v25 (Step152): a save written before the grounds existed loads them FULL
  // from its own config — the seeds are the world's, so nothing is invented.
  const foodDeposits =
    deposits.food === undefined
      ? normalizeDeposits(foodSeeds)
      : expectDeposits(deposits.food, "deposits.food");
  for (const [field, record] of [
    ["wood", woodDeposits],
    ["stone", stoneDeposits],
    ["food", foodDeposits],
  ] as const) {
    for (const key of Object.keys(record)) {
      const { x, y } = parseCellKey(key);
      if (!inBounds(x, y, bounds)) {
        throw new SaveValidationError(`deposits.${field} has an out-of-bounds cell: ${key}`);
      }
    }
  }

  return { config, generated, woodDeposits, stoneDeposits, foodDeposits };
}

/** Le stock et le report de pourrissement (Step067). */
export function readResources(doc: Record<string, unknown>): {
  stock: ResourceStock;
  foodSpoilCarry: number;
} {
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

  return { stock, foodSpoilCarry };
}

/**
 * La grille bâtie, et les cellules qu'elle occupe (les routes s'en servent juste
 * après pour refuser un recouvrement).
 */
export function readBuildings(
  doc: Record<string, unknown>,
  bounds: { width: number; height: number },
  generated: WorldParts["generated"],
  deposits: DepositTables,
): { buildings: Record<string, Building>; buildingCells: Set<string> } {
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
    if (deposits.woodDeposits[key] || deposits.stoneDeposits[key] || deposits.foodDeposits[key]) {
      throw new SaveValidationError(`building ${building.id} sits on a deposit: ${key}`);
    }
  }
  return { buildings, buildingCells };
}

/** Les routes, vérifiées contre la carte ET contre la grille bâtie. */
export function readRoads(
  doc: Record<string, unknown>,
  bounds: { width: number; height: number },
  generated: WorldParts["generated"],
  buildingCells: Set<string>,
): Record<string, Road> {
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
  return roads;
}

/** Les compteurs de la colonie : combien d'êtres, de ticks, de bâtiments, de routes. */
export function readCounters(doc: Record<string, unknown>): {
  population: number;
  ageStartPopulation: number;
  tick: number;
  buildingCounter: number;
  roadCounter: number;
} {
  const population = expectNonNegativeInt(doc.population, "population");
  return {
    population,
    // v26 (Step158, lot C): the age's starting population, read by the
    // end-of-age bilan. A save written before v26 never recorded one, and the
    // only baseline its file can support is the colony it saved — claiming a
    // loss from a number the save never held would be an invented reading.
    ageStartPopulation:
      doc.ageStartPopulation === undefined
        ? population
        : expectNonNegativeInt(doc.ageStartPopulation, "ageStartPopulation"),
    tick: expectNonNegativeInt(doc.tick, "tick"),
    buildingCounter: expectPositiveInt(doc.buildingCounter, "buildingCounter"),
    roadCounter: expectPositiveInt(doc.roadCounter, "roadCounter"),
  };
}

/** Pollution, eau sous pression, âge — les stocks bornés par une loi. */
export function readEnvironment(doc: Record<string, unknown>): {
  pollution: number;
  waterPressure: number;
  waterCrisisTicks: number;
  waterReserveLatched: boolean;
  age: number;
} {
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
  // Step153: an age past the last one with content is repaired, not rejected.
  // A build shipped with the "Advance to Age 4" button could legitimately
  // save at Age 4, and there is nothing in that age to lose — clamping keeps
  // the colony, refusing would destroy the save over a UI bug.
  const age = Math.min(expectPositiveInt(doc.age, "age"), maxAge());
  return { pollution, waterPressure, waterCrisisTicks, waterReserveLatched, age };
}

/** Les technologies achetées, sans doublon et connues du contenu. */
export function readTechs(doc: Record<string, unknown>): string[] {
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
  return researchedTechs;
}

/** Les événements contrôlés (Step047) : forme stricte, kinds connus. */
export function readEvents(doc: Record<string, unknown>): {
  events: ActiveEvent[];
  eventsEnabled: boolean;
  eventFrequency: EventFrequency;
  eventsDrawn: number;
  nextEventTick: number;
} {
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
  return {
    events,
    eventsEnabled,
    eventFrequency: eventFrequency as EventFrequency,
    eventsDrawn,
    nextEventTick,
  };
}

/**
 * L'usure des outils. v23 (D7, 2026-11-21): wear ships ON (from Age 3 —
 * `WEAR_START_AGE`; this comment used to say Age 2), so a
 * save written before the flag existed adopts the shipped law instead of
 * freezing a law the game no longer plays. Ages 1 and 2 are unaffected either
 * way — the bill starts at 3.
 */
export function readWear(doc: Record<string, unknown>): boolean {
  return doc.wearEnabled === undefined ? true : expectBoolean(doc.wearEnabled, "save.wearEnabled");
}
