import {
  DEFAULT_DIFFICULTY,
  resolveRules,
  type DifficultyId,
} from "@/content/difficulties.js";
import type { Rules } from "@/domain/rules/rules.js";
import { createInitialResourceStock, type ResourceStock } from "@/domain/resource/resource.js";
import { createWorld, type World, type WorldConfig } from "@/domain/world/world.js";
import { normalizeDeposits, type Deposits } from "@/domain/world/deposits.js";
import { STARTING_AGE } from "@/content/progression.js";
import type { Building } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import type { ActiveEvent, EventFrequency } from "@/domain/events/events.js";
import { composeOpening } from "./bootstrap.js";

/**
 * Canonical simulation state: facts only, no derived values, no
 * rendering/UI objects (ADR-001, docs/game/04-ARCHITECTURE.md §7).
 */
export interface GameState {
  world: World;
  worldConfig: WorldConfig;
  /** Fixed simulation tick; monotonic, starts at 0. */
  tick: number;
  resources: ResourceStock;
  /**
   * Fractional remainder of the last food conservation loss, in [0, 1)
   * (Step067). Persisted: the granary stock is an integer, so without this
   * carry the 3%/tick law would silently round to nothing below 34 units
   * and a save/load would change the trajectory.
   */
  foodSpoilCarry: number;
  /** Aggregate population (ADR-004): one number, no individual entities. */
  population: number;
  /**
   * Population when the CURRENT age began (Step158, lot C). The session
   * contract (`docs/game/12-SESSION-CONTRACT.md` §1) promises the player
   * reaches the next age "with every colonist they started with", and the
   * end-of-age bilan on the objective banner reads that promise against this
   * baseline. Boot: the opening's colonists; on advance: the colony that
   * crossed the door. Persisted (v26): a reload must not invent a loss.
   */
  ageStartPopulation: number;
  buildings: Record<string, Building>;
  roads: Record<string, Road>;
  /** Finite cell-keyed deposits; exhausted entries remain at 0. */
  woodDeposits: Deposits;
  stoneDeposits: Deposits;
  /**
   * Foraging grounds (Step152): the food a band can GATHER before it farms.
   * Finite like wood, and the only food source of a stone-age opening.
   */
  foodDeposits: Deposits;
  /** Global pollution stock, 0–100 (environment system, Step014). */
  pollution: number;
  /**
   * Hydric pressure gauge, integer 0–100 (Step078). Rises while the water
   * shortage is severe, holds during a light deficit, and falls only once
   * coverage is back to 100 % — persisted so a reload cannot launder a crisis.
   */
  waterPressure: number;
  /**
   * Consecutive ticks the gauge has spent at its maximum (Step081, Step080
   * model B), 0–10. One colonist leaves when it reaches 10; it drops to 0 the
   * moment coverage returns, so an interrupted crisis restarts its count
   * instead of resuming on the global clock. Persisted: a reload must not
   * postpone (or advance) a departure.
   */
  waterCrisisTicks: number;
  /**
   * Difficulté choisie au démarrage (Step170). Persistée : une partie se
   * recharge avec la difficulté qu'elle a jouée. Le menu n'expose encore que
   * `standard` ; c'est `DIFFICULTIES` qui décide de ce qui existe.
   */
  difficulty: DifficultyId;
  /**
   * Les règles résolues de cette partie (Step170). Les lois lisent `state.rules`
   * et jamais une constante de module : c'est ce qui permet d'ajouter une
   * difficulté sans toucher au moteur. Résolues une fois, en copie, au
   * démarrage — `resolveRules` garantit qu'aucun état ne partage l'objet du
   * contenu.
   */
  rules: Rules;
  /**
   * Whether the hydric worker reserve is engaged (Step082b, Step082a model B1).
   * Armed by the grave band (pressure 75); released only once the ordinary
   * order can serve at least 75 % of the colony — the band where the gauge
   * holds instead of rising, so a release can never be followed by a re-arm.
   * Persisted: a reload must not re-run the release.
   */
  waterReserveLatched: boolean;
  /**
   * Share of the colony whose needs of the current age are covered, 0–100
   * (Step167 P3). Written by the tick (`updateSatisfaction`), read by the
   * panel and the age doors: one number, one writer, no second estimate.
   */
  satisfaction: number;
  /**
   * Consecutive ticks at the CURRENT satisfaction band (0 = it just changed),
   * the input of the age doors' "tier held" requirement (Step167 P4).
   */
  satisfactionPalierTicks: number;
  /**
   * Ticks consécutifs sous le seuil de mécontentement de la partie (Step169 :
   * 90, `state.rules.satisfaction.departureTicks`). Au délai, un colon s'en va
   * et le compteur repart de zéro — même convention que la crise hydrique, donc
   * un rechargement ne peut pas blanchir un village mécontent.
   */
  mecontentementTicks: number;
  /** Current civilization age (progression, Step016). */
  age: number;
  /** Researched technology ids (progression, Step016). */
  researchedTechs: string[];
  /** Next deterministic entity id counters ("building-N" / "road-N"). */
  buildingCounter: number;
  roadCounter: number;
  /** Active controlled events (Step047): rate modifiers, bounded duration. */
  events: ActiveEvent[];
  /** Events master switch — sandbox default is OFF (design rule §24). */
  eventsEnabled: boolean;
  /** Recurrence cursor of the seeded draws (D4). */
  eventFrequency: EventFrequency;
  /** Seeded draw sequence index (ADR-007): f(seed, occurrence) is pure. */
  eventsDrawn: number;
  /** Tick at which the next draw fires; 0 = fires on the next resolution. */
  nextEventTick: number;
  /**
   * Whether tools wear out (D7, 2026-11-21). ON in the shipped game, from Age 2
   * (`WEAR_START_AGE`): Age 1 cannot pay the bill at all — no wood, no free
   * worker — and the measurement is in the D7 card §7. The flag stays so an
   * experiment (and a test) can read the colony without the bill.
   */
  wearEnabled: boolean;
  /**
   * Workplaces resting this tick for want of a tool. DERIVED every tick by the
   * wear phase and never saved: a reload must recompute it, not inherit it.
   */
  restingWorkplaces: Record<string, true>;
}

/** Opening choice: "d2" is the shipped day-0 colony (Step021); "empty" is the
 * Colony Center alone, so the first move can be tested from nothing; "village"
 * is the Step167 start — an empty board, five colonists and the measured kit,
 * with the Center left for the player to place. */
export type Opening = "d2" | "empty" | "village";

export interface InitialStateOptions {
  /** Which opening to compose. Defaults to the shipped D2 colony. */
  opening?: Opening;
  /** Difficulté à résoudre en règles (Step170). Défaut : la livrée. */
  difficulty?: DifficultyId;
}

export function createInitialState(
  config: WorldConfig,
  options: InitialStateOptions = {},
): GameState {
  const world = createWorld(config);
  const canonicalConfig = canonicalWorldConfig(config);
  const difficulty = options.difficulty ?? DEFAULT_DIFFICULTY;
  const state: GameState = {
    world,
    worldConfig: canonicalConfig,
    difficulty,
    rules: resolveRules(difficulty),
    tick: 0,
    resources: createInitialResourceStock(),
    foodSpoilCarry: 0,
    population: 0,
    ageStartPopulation: 0,
    buildings: {},
    roads: {},
    woodDeposits: normalizeDeposits(config.woodDeposits ?? []),
    stoneDeposits: normalizeDeposits(config.stoneDeposits ?? []),
    foodDeposits: normalizeDeposits(config.foodDeposits ?? []),
    pollution: 0,
    waterPressure: 0,
    waterCrisisTicks: 0,
    waterReserveLatched: false,
    satisfaction: 100,
    satisfactionPalierTicks: 0,
    mecontentementTicks: 0,
    age: STARTING_AGE,
    researchedTechs: [],
    buildingCounter: 1,
    roadCounter: 1,
    events: [],
    eventsEnabled: false,
    eventFrequency: "normal",
    eventsDrawn: 0,
    nextEventTick: 0,
    wearEnabled: true,
    restingWorkplaces: {},
  };

  composeOpening(state, options.opening);
  // The first age starts with the colony the opening composed: ten colonists
  // for the shipped D2 board, none for `?empty=1`.
  state.ageStartPopulation = state.population;
  // Step169 : la jauge part PLEINE et descend. Elle ne se recale plus sur le
  // ratio du tick 0 (Step167 §1.1.1 la faisait ouvrir à 0 % pour un village
  // sans toit) : mesuré, un départ à 0 % passait la première minute en
  // `precaire` et repoussait le premier colon au tick 59, alors que la maison
  // arrive au tick 10. Une jauge qui part à 100 et glisse de 2 points par tick
  // laisse le joueur corriger avant que la bande ne se dégrade — c'est le
  // modèle city builder du Step169, et c'est ce qui rend le 0/0/0 lisible.
  return state;
}

/**
 * Canonical config shape: every key always present. Keeps persistence
 * round-trips lossless (serialize/parse build the identical shape).
 */
function canonicalWorldConfig(config: WorldConfig): WorldConfig {
  return {
    seed: config.seed,
    width: config.width,
    height: config.height,
    blockedCells: [...(config.blockedCells ?? [])],
    woodDeposits: [...(config.woodDeposits ?? [])],
    stoneDeposits: [...(config.stoneDeposits ?? [])],
    foodDeposits: [...(config.foodDeposits ?? [])],
  };
}