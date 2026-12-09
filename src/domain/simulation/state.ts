import { D2_OPENING, START_KIT } from "@/content/openings.js";
import { createInitialResourceStock, type ResourceStock } from "@/domain/resource/resource.js";
import { createWorld, type World, type WorldConfig } from "@/domain/world/world.js";
import { normalizeDeposits, type Deposits } from "@/domain/world/deposits.js";
import { cellKey } from "@/domain/shared/cells.js";
import { STARTING_AGE } from "@/content/progression.js";
import { COLONY_CENTER_ID, type Building } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import type { ActiveEvent, EventFrequency } from "@/domain/events/events.js";
import { composeD2Colony, seedForagingGrounds } from "./opening.js";
import { satisfactionPercent } from "@/domain/population/satisfaction.js";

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
   * Consecutive ticks under `DISCONTENT_THRESHOLD` (0–60). At 60 one colonist
   * leaves and the counter restarts — the same convention as the hydric
   * crisis, so a reload cannot launder a discontent village.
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
}

export function createInitialState(
  config: WorldConfig,
  options: InitialStateOptions = {},
): GameState {
  const world = createWorld(config);
  const canonicalConfig = canonicalWorldConfig(config);
  const state: GameState = {
    world,
    worldConfig: canonicalConfig,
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

  // The village owns no anchor: the player places it (Step167). Every read of
  // the anchor is guarded, so the ticks before the pose simply produce nothing.
  if (options.opening !== "village") prePlaceColonyCenter(state);
  if (options.opening === "empty") grantEmptyOpening(state);
  else if (options.opening === "village") grantVillageOpening(state);
  else composeD2Colony(state);
  // The first age starts with the colony the opening composed: ten colonists
  // for the shipped D2 board, none for `?empty=1`.
  state.ageStartPopulation = state.population;
  // Tick 0 has measured no harvest, but it has an opening: the starting stock
  // feeds and waters the colonists it composed, so the bar opens on the truth
  // the board states — and the village start opens at 0 %, because five
  // colonists with no house have no roof (Step167 §1.1.1).
  state.satisfaction = satisfactionPercent(state, state.population, state.population);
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

/**
 * Day-0 bootstrap (Step004 mandate): every new colony owns exactly one
 * Colony Center, operational from tick 0, placed deterministically at the
 * bottom-right-most buildable cell (y desc / x desc, skipping blocked
 * cells and deposits). The anchor is never player-placed and is the
 * anti-self-lock recovery path at any population.
 */
function prePlaceColonyCenter(state: GameState): void {
  for (let y = state.world.height - 1; y >= 0; y--) {
    for (let x = state.world.width - 1; x >= 0; x--) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key]) continue;
      if (state.woodDeposits[key] || state.stoneDeposits[key] || state.foodDeposits[key]) continue;
      const anchor: Building = {
        id: COLONY_CENTER_ID,
        type: "colonyCenter",
        x,
        y,
        status: "operational",
        constructionTicksLeft: 0,
        staffed: false,
        active: true,
        // after `active`, like createBuilding: the save is a JSON string and
        // two states that differ only in key order would not round-trip
        level: 1,
      };
      state.buildings[COLONY_CENTER_ID] = anchor;
      return;
    }
  }
  throw new Error("world has no buildable cell for the Colony Center");
}


/**
 * The empty opening (?empty=1): the anchor alone, no structures, no roads and
 * no colonists — the admission law brings the first one as soon as a residence
 * stands and the land can feed it (the Center's trickle pays for that first
 * mouth, Step166), so the opening teaches the loop instead of granting it.
 *
 * The stock is the D2 grant and must stay so: since D3 placement is paid in
 * materials, starting at 0 wood closes the loop for good (no lumber camp, so no
 * wood, so nothing), and an empty colony would be a dead colony rather than a
 * hard start. What changes is the STRUCTURES, not the means.
 */
/**
 * The village start (Step167): five colonists, the measured kit, nothing built.
 * No foraging grounds yet — they are planed around the anchor, and there is no
 * anchor until the player places one (`placeColonyCenter`).
 */
function grantVillageOpening(state: GameState): void {
  state.population = START_KIT.population;
  state.resources.food = START_KIT.food;
  state.resources.water = START_KIT.water;
  state.resources.wood = START_KIT.wood;
  state.resources.planks = START_KIT.planks;
}

function grantEmptyOpening(state: GameState): void {
  // Somewhere to forage (Step152): the bare band owns grounds even though it
  // owns nothing else, so the first hut is a placement, not a miracle.
  seedForagingGrounds(state);
  state.resources.food = D2_OPENING.food;
  state.resources.water = D2_OPENING.water;
  // A bare anchor needs more timber than the D2 colony's first move: bootstrapping
  // a working pair costs two houses (6), a farm (3) and a well (5), so 12 would
  // stop the colony one purchase short of its own first colonist.
  state.resources.wood = D2_OPENING.wood + 8;
  state.resources.planks = D2_OPENING.planks;
}
