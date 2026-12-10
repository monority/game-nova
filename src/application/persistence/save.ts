import type { GameState } from "@/domain/simulation/state.js";
import { resolveRules } from "@/content/difficulties.js";
import {
  MIGRATABLE_SAVE_VERSION,
  SAVE_VERSION,
  SaveValidationError,
} from "./save-format.js";
import { isRecord } from "./save-guards.js";
import { migrateToCurrent } from "./save-migrations.js";
import {
  readBuildings,
  readCounters,
  readDifficulty,
  readEnvironment,
  readSatisfaction,
  readEvents,
  readResources,
  readRoads,
  readTechs,
  readWear,
  readWorld,
} from "./save-sections.js";

/**
 * The loader (Step097 split into four modules, no behaviour change):
 *
 * - `save-format.ts` — the format, its version, the writer;
 * - `save-guards.ts` — the strict shape vocabulary;
 * - `save-migrations.ts` — the value-preserving chain from v13 to the format;
 * - `save-sections.ts` — the per-section readers (Step153, 2026-12-05: taken
 *   out of `parseSave`, which was 257 lines of validations in a row);
 * - this file — the ORDER those sections are read in, and the assembly of the
 *   state. It is the only place that decides what a valid colony IS.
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
} from "./save-format.js";

/** Le garde du format : absent, non numérique, trop ancien ou trop récent. */
function checkSaveVersion(input: Record<string, unknown>): void {
  const version = input.formatVersion;
  if (typeof version !== "number" || !Number.isFinite(version)) {
    throw new SaveValidationError(`unsupported save version: ${String(version)}`);
  }
  if (version < MIGRATABLE_SAVE_VERSION || version > SAVE_VERSION) {
    throw new SaveValidationError(
      `unsupported save version: ${String(version)} (expected ${SAVE_VERSION}, migratable from ${MIGRATABLE_SAVE_VERSION})`,
    );
  }
}

/**
 * La difficulté de la sauvegarde et les règles qu'elle résout. Lue AVANT le
 * reste, parce que les bornes des compteurs (pression max, délai de départ)
 * sont celles de SES règles — valider un compteur contre la difficulté
 * `standard` refuserait une sauvegarde légitime d'une difficulté plus lente.
 */
function readSaveRules(doc: Record<string, unknown>): {
  difficulty: GameState["difficulty"];
  rules: GameState["rules"];
} {
  const difficulty = readDifficulty(doc);
  return { difficulty, rules: resolveRules(difficulty) };
}

export function parseSave(input: unknown): GameState {
  if (!isRecord(input)) throw new SaveValidationError("save is not an object");
  checkSaveVersion(input);
  // sequential migration chain: v13 -> ... -> v21 -> v22; v23-v26 added
  // optional fields whose absence means the old behaviour, so they need no step
  const doc = migrateToCurrent(input);

  // The order below is the loader's own: the world first (everything else is
  // judged against its bounds and cells), then the stock, then the grid, then
  // the counters that depend on nothing.
  const world = readWorld(doc);
  const bounds = { width: world.config.width, height: world.config.height };
  const { difficulty, rules } = readSaveRules(doc);
  const { stock, foodSpoilCarry } = readResources(doc);
  const { buildings, buildingCells } = readBuildings(doc, bounds, world.generated, world);
  const roads = readRoads(doc, bounds, world.generated, buildingCells);
  const { population, ageStartPopulation, tick, buildingCounter, roadCounter } = readCounters(doc);
  const { pollution, waterPressure, waterCrisisTicks, waterReserveLatched, age } =
    readEnvironment(doc, rules.water);
  const { satisfaction, satisfactionPalierTicks, mecontentementTicks } =
    readSatisfaction(doc, rules.satisfaction);
  const researchedTechs = readTechs(doc);
  const { events, eventsEnabled, eventFrequency, eventsDrawn, nextEventTick } = readEvents(doc);

  return {
    world: world.generated,
    worldConfig: world.config,
    difficulty,
    rules,
    tick,
    resources: stock,
    foodSpoilCarry,
    population,
    ageStartPopulation,
    buildings,
    roads,
    woodDeposits: world.woodDeposits,
    stoneDeposits: world.stoneDeposits,
    foodDeposits: world.foodDeposits,
    pollution,
    waterPressure,
    waterCrisisTicks,
    waterReserveLatched,
    satisfaction,
    satisfactionPalierTicks,
    mecontentementTicks,
    age,
    researchedTechs,
    buildingCounter,
    roadCounter,
    events,
    eventsEnabled,
    eventFrequency,
    eventsDrawn,
    nextEventTick,
    wearEnabled: readWear(doc),
    // Derived every tick by the wear phase; a reload recomputes it.
    restingWorkplaces: {},
  };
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
