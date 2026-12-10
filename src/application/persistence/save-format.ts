import type { Building } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import type { Deposits } from "@/domain/world/deposits.js";
import type { ResourceStock } from "@/domain/resource/resource.js";
import type { ActiveEvent, EventFrequency } from "@/domain/events/events.js";
import type { GameState } from "@/domain/simulation/state.js";

/**
 * The save format and its writer (Step097 split). Saves contain canonical
 * state only: world CONFIGURATION (terrain is deterministically regenerated
 * from the seed, ADR-005), current deposit amounts, resources, population,
 * buildings, roads, counters. Never renderer/UI/derived data
 * (docs/SAVE-FORMAT.md §3).
 *
 * Versioned persistence (ADR-006). This rebuild starts fresh at v13 — no
 * legacy migration chain (user decision; no legacy saves exist).
 */

/** v28 (Step176) : le coffre à bois de chaque maison (`building.wood`).
 *  Absent avant, lu comme zéro — une maison froide, pas une erreur. */
export const SAVE_VERSION = 28;
/** Oldest save version this build can migrate forward. */
export const MIGRATABLE_SAVE_VERSION = 13;
/**
 * Sanity bound on a loaded map, in cells — NOT a design limit (the shipped
 * worlds are 16×16). Terrain is regenerated from the config before any other
 * field is validated, so a corrupt document asking for a 100000×100000 world
 * would spend the whole budget seeding obstacles before a single field could be
 * rejected. A map this large is corrupt data, never a colony.
 */
export const MAX_SAVE_CELLS = 65_536;
/** Same reasoning for a list a corrupt document could inflate without bound. */
export const MAX_SAVE_EVENTS = 1_024;
/** The single localStorage slot this game reads and writes. */
export const SAVE_STORAGE_KEY = "nova-save";

interface SaveDocument {
  formatVersion: number;
  world: {
    seed: string;
    width: number;
    height: number;
    blockedCells: string[];
    woodDeposits: Array<{ x: number; y: number; amount: number }>;
    stoneDeposits: Array<{ x: number; y: number; amount: number }>;
    /** v25 (Step152): the foraging grounds the opening seeds. */
    foodDeposits?: Array<{ x: number; y: number; amount: number }>;
  };
  deposits: { wood: Deposits; stone: Deposits; food?: Deposits };
  pollution: number;
  /** Hydric pressure gauge, 0–100 integer (Step078). */
  waterPressure: number;
  /** Consecutive critical ticks, 0–10 (Step081). */
  waterCrisisTicks: number;
  /** Hydric reserve latch (Step082b). */
  waterReserveLatched: boolean;
  age: number;
  researchedTechs: string[];
  tick: number;
  resources: ResourceStock;
  /** Fractional remainder of the food conservation loss (Step067). */
  foodSpoilCarry: number;
  population: number;
  /**
   * v26 (Step158, lot C): the population the current age began with, read by
   * the objective banner's end-of-age bilan. Absent in older saves, where no
   * baseline was written: the loader reads the saved population, so a reload
   * can never claim a loss the file did not record.
   */
  ageStartPopulation?: number;
  buildings: Building[];
  roads: Road[];
  buildingCounter: number;
  roadCounter: number;
  events: ActiveEvent[];
  eventsEnabled: boolean;
  eventFrequency: EventFrequency;
  eventsDrawn: number;
  nextEventTick: number;
  /** v23: whether tools wear out. Absent in older saves: the shipped law. */
  wearEnabled?: boolean;
  /**
   * Step167 P3: the satisfaction bar — the percentage (0–100), the ticks
   * spent in its current band, and the consecutive ticks under the discontent
   * threshold (0–60). Absent in older saves: the loader reads the values a
   * colony saved before the bar existed could honestly claim (100, 0, 0) —
   * nobody was ever punished by a law that did not run.
   */
  satisfaction?: number;
  satisfactionPalierTicks?: number;
  mecontentementTicks?: number;
  /**
   * v27 (Step170) : la difficulté de la partie. On persiste l'identifiant, pas
   * les règles résolues : les règles sont du CONTENU, et une sauvegarde dit
   * quelle difficulté elle a jouée, pas une copie figée de ses nombres (même
   * doctrine que les prix des bâtiments, eux aussi relus du contenu).
   *
   * Absent (v26 et avant) : `standard`, exactement les règles sous lesquelles
   * ces colonies ont été jouées.
   */
  difficulty?: string;
}

/**
 * Invalid saves are rejected explicitly — never loaded as plausible state
 * (docs/ERROR-HANDLING.md §4). The class lives with the format because every
 * module of this folder throws it.
 */
export class SaveValidationError extends Error {}

export function serialize(state: GameState): SaveDocument {
  return {
    formatVersion: SAVE_VERSION,
    world: {
      seed: state.worldConfig.seed,
      width: state.worldConfig.width,
      height: state.worldConfig.height,
      blockedCells: [...(state.worldConfig.blockedCells ?? [])],
      woodDeposits: (state.worldConfig.woodDeposits ?? []).map((d) => ({ ...d })),
      stoneDeposits: (state.worldConfig.stoneDeposits ?? []).map((d) => ({ ...d })),
      foodDeposits: (state.worldConfig.foodDeposits ?? []).map((d) => ({ ...d })),
    },
    deposits: {
      wood: Object.fromEntries(
        Object.entries(state.woodDeposits).map(([key, cell]) => [key, { ...cell }]),
      ),
      stone: Object.fromEntries(
        Object.entries(state.stoneDeposits).map(([key, cell]) => [key, { ...cell }]),
      ),
      food: Object.fromEntries(
        Object.entries(state.foodDeposits).map(([key, cell]) => [key, { ...cell }]),
      ),
    },
    pollution: state.pollution,
    waterPressure: state.waterPressure,
    waterCrisisTicks: state.waterCrisisTicks,
    waterReserveLatched: state.waterReserveLatched,
    age: state.age,
    researchedTechs: [...state.researchedTechs],
    tick: state.tick,
    resources: { ...state.resources },
    foodSpoilCarry: state.foodSpoilCarry,
    population: state.population,
    ageStartPopulation: state.ageStartPopulation,
    buildings: Object.values(state.buildings).map((b) => ({ ...b })),
    roads: Object.values(state.roads).map((r) => ({ id: r.id, cells: [...r.cells] })),
    buildingCounter: state.buildingCounter,
    roadCounter: state.roadCounter,
    events: state.events.map((event) => ({ ...event })),
    eventsEnabled: state.eventsEnabled,
    eventFrequency: state.eventFrequency,
    eventsDrawn: state.eventsDrawn,
    nextEventTick: state.nextEventTick,
    wearEnabled: state.wearEnabled,
    satisfaction: state.satisfaction,
    satisfactionPalierTicks: state.satisfactionPalierTicks,
    mecontentementTicks: state.mecontentementTicks,
    difficulty: state.difficulty,
  };
}

export function saveToString(state: GameState): string {
  return JSON.stringify(serialize(state));
}
