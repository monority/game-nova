import { createInitialResourceStock, type ResourceStock } from "@/domain/resource/resource.js";
import { createWorld, isBlocked, type World, type WorldConfig } from "@/domain/world/world.js";
import { addDepositSeeds, normalizeDeposits, type Deposits } from "@/domain/world/deposits.js";
import {
  planForagingGrounds,
  type ForagePlot,
  type ForagingRequest,
} from "@/domain/world/foraging.js";
import { cellKey } from "@/domain/shared/cells.js";
import { STARTING_AGE } from "@/content/progression.js";
import {
  D2_FOOD_GROUNDS,
  FOOD_GROUND_AMOUNT_PER_CELL,
} from "@/content/gathering.js";
import { createBuilding, type Building } from "@/domain/building/building.js";
import { createRoad, type Road } from "@/domain/road/road.js";
import type { ActiveEvent, EventFrequency } from "@/domain/events/events.js";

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
 * Colony Center alone, so the first move can be tested from nothing. */
export type Opening = "d2" | "empty";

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

  prePlaceColonyCenter(state);
  if (options.opening === "empty") grantEmptyOpening(state);
  else composeD2Colony(state);
  // The first age starts with the colony the opening composed: ten colonists
  // for the shipped D2 board, none for `?empty=1`.
  state.ageStartPopulation = state.population;
  return state;
}

const COLONY_CENTER_ID = "colony-center";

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
 * D2 day-0 colony (Step021, docs/game/02-MVP.md; park added by Step083): a
 * small FUNCTIONING colony of 10 inhabitants, granted free - placement costs
 * are not charged. Counts follow the rate math: 10 mouths need 10 food + 10
 * water per tick, producers yield 2. Residences need no roads; every
 * workplace gets an adjacent road cell. All buildings start operational;
 * staffing assigns on the first tick per the normal timing contract.
 * Treasury stays INITIAL_TREASURY (100): the opening pressure is
 * preserved, but the colony is viable (Step020 evidence).
 *
 * Step152 (2026-12-04): the colony no longer ships ANY farm. Five gathering
 * huts stand on five foraging grounds instead (2 food/tick each, plus the
 * Center's trickle = 11 against 10 mouths), so the opening is fed by the land
 * it stands on and the farm becomes something the player buys. Same posts, same
 * hands (five huts + five wells staff all ten colonists): only the SOURCE
 * changed, and it now runs out.
 */
const D2_POPULATION = 10;
const D2_RESIDENCES = 10;
const D2_WELLS = 5;
const D2_PARKS = 1;
/**
 * Starter timber (stone age, 2026-12-04). The opening used to be GIVEN two
 * workshops and 12 planks, because a plank was the only way to build a house
 * and the workshop was the only source of planks — a loop that had to be
 * short-circuited by hand. Age 1 pays in wood now, so the short circuit is a
 * bundle of felled logs instead: 12 wood is four light buildings (three each),
 * enough to raise the housing or the first camp the colony needs without
 * handing the player a finished industry.
 */
const D2_WOOD = 12;
const D2_PLANKS = 0;
// Tier1: exported as the single source of truth — storage derives its
// base capacities from these (storage.ts), so the two can no longer drift.
export const D2_FOOD = 60;
export const D2_WATER = 40;

/**
 * The band's larder (Step152). `domain/world/foraging.ts` owns WHERE the plots
 * go and why (a ground, a hut and a path reserved as one piece, one ground per
 * hut); this only applies the answer to the state — deposits and the world
 * config both, so a save round-trips the seeds exactly the way wood and stone
 * already do.
 *
 * Seeded for the bare opening too: `?empty=1` must have somewhere to forage, or
 * "start from nothing" would mean "start with no food source at all" — the dead
 * colony the opening exists to avoid.
 */
function seedForagingGrounds(state: GameState): ForagePlot[] {
  const anchor = state.buildings[COLONY_CENTER_ID];
  if (!anchor) return [];
  const request: ForagingRequest = {
    world: state.world,
    anchor,
    occupied: new Set(Object.values(state.buildings).map((b) => cellKey(b.x, b.y))),
    deposits: [state.woodDeposits, state.stoneDeposits, state.foodDeposits],
    count: D2_FOOD_GROUNDS,
    amount: FOOD_GROUND_AMOUNT_PER_CELL,
  };
  const { plots, seeds } = planForagingGrounds(request);
  addDepositSeeds(state.foodDeposits, seeds);
  state.worldConfig.foodDeposits = [...(state.worldConfig.foodDeposits ?? []), ...seeds];
  return plots;
}

function composeD2Colony(state: GameState): void {
  const taken = new Set<string>();
  for (const building of Object.values(state.buildings)) {
    taken.add(cellKey(building.x, building.y));
  }
  const neighbors = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  /**
   * The day-0 settlement grows AROUND its Colony Center, not from the board's
   * top-left corner (fixed 2026-11-22). With the whole board framed, a
   * corner-born colony read as a two-row strip at the horizon, 24 cells from
   * its own anchor; the first screen showed an empty field and a far colony.
   * Cells are taken by Chebyshev ring around the anchor (row-major tie-break,
   * so the composition stays deterministic). A workplace only takes a spot
   * that still has a free orthogonal neighbour: its road is placed there just
   * after, and a dense block could otherwise leave no room for it.
   */
  function free(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) return false;
    const key = cellKey(x, y);
    if (taken.has(key) || isBlocked(state.world, x, y)) return false;
    return !state.woodDeposits[key] && !state.stoneDeposits[key] && !state.foodDeposits[key];
  }
  function freeSpot(withRoad: boolean): { x: number; y: number } {
    const anchor = state.buildings[COLONY_CENTER_ID];
    if (!anchor) throw new Error("D2 colony has no Colony Center");
    let best: { x: number; y: number; ring: number; order: number } | null = null;
    for (let y = 0; y < state.world.height; y++) {
      for (let x = 0; x < state.world.width; x++) {
        if (!free(x, y)) continue;
        if (withRoad && !neighbors.some((d) => free(x + d.x, y + d.y))) continue;
        const ring = Math.max(Math.abs(x - anchor.x), Math.abs(y - anchor.y));
        const order = y * state.world.width + x;
        if (!best || ring < best.ring || (ring === best.ring && order < best.order)) {
          best = { x, y, ring, order };
        }
      }
    }
    if (!best) throw new Error("world has no room for the D2 colony");
    taken.add(cellKey(best.x, best.y));
    return { x: best.x, y: best.y };
  }
  const placeAt = (
    type: "residence" | "gatheringHut" | "well" | "park",
    spot: { x: number; y: number },
    withRoad: boolean,
    roadCell?: { x: number; y: number },
  ): void => {
    if (withRoad) {
      const road =
        roadCell ??
        neighbors.map((d) => ({ x: spot.x + d.x, y: spot.y + d.y })).find((c) => free(c.x, c.y));
      if (!road) throw new Error("world has no room for D2 roads");
      taken.add(cellKey(road.x, road.y));
      const roadId = "road-" + String(state.roadCounter);
      state.roadCounter += 1;
      state.roads[roadId] = createRoad(roadId, [cellKey(road.x, road.y)]);
    }
    const id = "building-" + String(state.buildingCounter);
    state.buildingCounter += 1;
    const building = createBuilding(id, type, spot.x, spot.y);
    building.status = "operational";
    building.constructionTicksLeft = 0;
    state.buildings[id] = building;
  };
  const place = (type: "residence" | "well" | "park", withRoad: boolean): void => {
    placeAt(type, freeSpot(withRoad), withRoad);
  };
  // The larder first: grounds are seeded before anything else, so the
  // settlement grows around them instead of covering them (Step152).
  const grounds = seedForagingGrounds(state);
  // The huts follow their grounds immediately, BEFORE the houses: measured on
  // the shipped board, ten residences placed first took every free cell around
  // the grounds and the opening shipped zero huts — the band starved on
  // +1/tick. Where each plot is (ground, hut, path, one ground per hut) is
  // `planForagingGrounds`' decision; this only applies it, in that order.
  for (const ground of grounds) {
    const spot = { x: ground.hutX, y: ground.hutY };
    if (!free(spot.x, spot.y)) continue;
    taken.add(cellKey(spot.x, spot.y));
    placeAt("gatheringHut", spot, true, { x: ground.roadX, y: ground.roadY });
  }
  for (let i = 0; i < D2_RESIDENCES; i++) place("residence", false);
  for (let i = 0; i < D2_WELLS; i++) place("well", true);
  // No workshop at day 0 (2026-12-04): Age 1 is the stone age and sawing is an
  // Age-2 act. The shops were not only free, they were the only plank source,
  // so the opening is what made the « usine » unavoidable.
  //
  // Step083 added a park to absorb the two unstaffed shops' emission (2/tick,
  // since emission is not gated on staffing). Day 0 now emits nothing, and the
  // park stays for its other half: it regrows an adjacent wood cell 1/tick,
  // which is the stone age's fuel. A park needs no road: absorption and
  // regrowth are pure adjacency, so no road cell is spent on it.
  for (let i = 0; i < D2_PARKS; i++) place("park", false);
  state.population = D2_POPULATION;
  state.resources.food = D2_FOOD;
  state.resources.water = D2_WATER;
  state.resources.wood = D2_WOOD;
  state.resources.planks = D2_PLANKS;
}

/**
 * The empty opening (?empty=1): the anchor alone, no structures, no roads and
 * no colonists — the admission law brings the first one as soon as a residence
 * stands, so the opening teaches the loop instead of granting it.
 *
 * The stock is the D2 grant and must stay so: since D3 placement is paid in
 * materials, starting at 0 wood closes the loop for good (no lumber camp, so no
 * wood, so nothing), and an empty colony would be a dead colony rather than a
 * hard start. What changes is the STRUCTURES, not the means.
 */
function grantEmptyOpening(state: GameState): void {
  // Somewhere to forage (Step152): the bare band owns grounds even though it
  // owns nothing else, so the first hut is a placement, not a miracle.
  seedForagingGrounds(state);
  state.resources.food = D2_FOOD;
  state.resources.water = D2_WATER;
  // A bare anchor needs more timber than the D2 colony's first move: bootstrapping
  // a working pair costs two houses (6), a farm (3) and a well (5), so 12 would
  // stop the colony one purchase short of its own first colonist.
  state.resources.wood = D2_WOOD + 8;
  state.resources.planks = D2_PLANKS;
}
