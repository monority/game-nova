import { D2_OPENING } from "@/content/openings.js";
import { COLONY_CENTER_ID, createBuilding } from "@/domain/building/building.js";
import { spiralSpot } from "@/domain/building/placement.js";
import { createRoad } from "@/domain/road/road.js";
import { cellKey, orthogonalNeighbors } from "@/domain/shared/cells.js";
import { addDepositSeeds } from "@/domain/world/deposits.js";
import {
  planForagingGrounds,
  type ForagePlot,
  type ForagingRequest,
} from "@/domain/world/foraging.js";
import {
  D2_FOOD_GROUNDS,
  FOOD_GROUND_AMOUNT_PER_CELL,
} from "@/content/gathering.js";
import { isBlocked } from "@/domain/world/world.js";
import type { GameState } from "./state.js";

/**
 * The shipped day-0 colony (Step163, out of `state.ts`): the settlement grows
 * around its anchor, the grounds are seeded before anything stands, and the
 * huts follow their grounds before the houses. A pure composition — every
 * number it applies comes from `content/openings.ts` — so the state module
 * owns the shape of the game and this file owns its first frame.
 */

const NEIGHBORS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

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
export function seedForagingGrounds(
  state: GameState,
  count: number = D2_FOOD_GROUNDS,
  amount: number = FOOD_GROUND_AMOUNT_PER_CELL,
): ForagePlot[] {
  const anchor = state.buildings[COLONY_CENTER_ID];
  if (!anchor) return [];
  const request: ForagingRequest = {
    world: state.world,
    anchor,
    occupied: new Set(Object.values(state.buildings).map((b) => cellKey(b.x, b.y))),
    deposits: [state.woodDeposits, state.stoneDeposits, state.foodDeposits],
    count,
    amount,
  };
  const { plots, seeds } = planForagingGrounds(request);
  addDepositSeeds(state.foodDeposits, seeds);
  state.worldConfig.foodDeposits = [...(state.worldConfig.foodDeposits ?? []), ...seeds];
  return plots;
}

/**
 * The player's Colony Center (Step167): free, fixed id, operational at once —
 * the tick's every read of the anchor is guarded, so until this runs the village
 * simply produces nothing.
 *
 * Step167-bis (owner, 2026-12-08): placing it plants NOTHING. « Ce n'est pas
 * parce qu'on place le centre de colonie que les ressources apparaissent. Les
 * ressources sont déjà sur la carte. » The foraging grounds ship in the board
 * (`SHIPPED_FOOD_DEPOSITS`), exactly like wood and stone, so the player can
 * choose a site next to food instead of receiving land from the anchor.
 */
/**
 * Le bois de la clairière (Step169) : le Centre s'installe avec quelques arbres
 * à portée.
 *
 * Pourquoi c'est une loi et pas une décoration : le kit de départ est 0/0/0, et
 * le seul filet anti-blocage est le bois que le Centre ramasse (1/tick) — or ce
 * ramassage exige un gisement ADJACENT. Mesuré sur le plateau vide : un Centre
 * posé loin des piles ne rendait rien, le camp gratuit restait sans main faute
 * de route connectée, et la colonie ne coupait plus jamais (0 bois au tick 200).
 * La clairière rend le plancher vrai : il y a toujours de quoi poser le premier
 * camp, et le Centre le ramasse même sans route.
 */
const CLEARING_WOOD = 60;

export function placeColonyCenter(state: GameState, x: number, y: number): void {
  const anchor = createBuilding(COLONY_CENTER_ID, "colonyCenter", x, y);
  // Two-tick construction belongs to the buildings the player buys, not to the
  // bootstrap: without an operational anchor the first colonists eat stock.
  anchor.status = "operational";
  anchor.constructionTicksLeft = 0;
  state.buildings[COLONY_CENTER_ID] = anchor;
  seedClearing(state, x, y);
}

/** Le premier voisin libre du Centre reçoit une petite pile de bois. */
function seedClearing(state: GameState, x: number, y: number): void {
  for (const cell of orthogonalNeighbors(x, y)) {
    if (cell.x < 0 || cell.y < 0) continue;
    if (cell.x >= state.world.width || cell.y >= state.world.height) continue;
    if (isBlocked(state.world, cell.x, cell.y)) continue;
    const key = cellKey(cell.x, cell.y);
    if (state.woodDeposits[key] || state.stoneDeposits[key] || state.foodDeposits[key]) continue;
    if (Object.values(state.buildings).some((b) => b.x === cell.x && b.y === cell.y)) continue;
    state.woodDeposits[key] = { remaining: CLEARING_WOOD, capacity: CLEARING_WOOD };
    return;
  }
}

type PlacerType = "residence" | "well" | "park";

/** One free cell of the composition: in bounds, unblocked, unclaimed, bare. */
function spotFree(
  state: GameState,
  taken: ReadonlySet<string>,
  x: number,
  y: number,
): boolean {
  if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) return false;
  const key = cellKey(x, y);
  if (taken.has(key) || isBlocked(state.world, x, y)) return false;
  return !state.woodDeposits[key] && !state.stoneDeposits[key] && !state.foodDeposits[key];
}

/**
 * The day-0 settlement grows AROUND its Colony Center, not from the board's
 * top-left corner (fixed 2026-11-22). With the whole board framed, a corner-born
 * colony read as a two-row strip at the horizon, 24 cells from its own anchor;
 * the first screen showed an empty field and a far colony. Cells are taken by
 * Chebyshev ring around the anchor (row-major tie-break, so the composition
 * stays deterministic). A workplace only takes a spot that still has a free
 * orthogonal neighbour: its road is placed there just after, and a dense block
 * could otherwise leave no room for it.
 */
function ringSpot(
  state: GameState,
  taken: Set<string>,
  anchor: { x: number; y: number } | undefined,
  withRoad: boolean,
): { x: number; y: number } {
  if (!anchor) throw new Error("D2 colony has no Colony Center");
  const free = (x: number, y: number): boolean =>
    spotFree(state, taken, x, y) &&
    (!withRoad || NEIGHBORS.some((d) => spotFree(state, taken, x + d.x, y + d.y)));
  const spot = spiralSpot({
    width: state.world.width,
    height: state.world.height,
    anchor: { x: anchor.x, y: anchor.y },
    isFree: free,
  });
  if (!spot) throw new Error("world has no room for the D2 colony");
  taken.add(cellKey(spot.x, spot.y));
  return spot;
}

/** One building, with its road cell when the composition asks for one. */
function writeBuilding(
  state: GameState,
  taken: Set<string>,
  type: PlacerType | "gatheringHut",
  spot: { x: number; y: number },
  withRoad: boolean,
  roadCell?: { x: number; y: number },
): void {
  if (withRoad) {
    const road =
      roadCell ??
      NEIGHBORS.map((d) => ({ x: spot.x + d.x, y: spot.y + d.y })).find((c) =>
        spotFree(state, taken, c.x, c.y),
      );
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
}

/**
 * The cell bookkeeping of one composition: what is still free, where the next
 * ring spot is, and the two writes (a building with or without its road).
 * `taken` is local to the composition, so two calls never share a board.
 */
function createPlacer(state: GameState): {
  free(x: number, y: number): boolean;
  place(type: PlacerType, withRoad: boolean): void;
  placeGround(ground: ForagePlot): void;
} {
  const taken = new Set<string>();
  for (const building of Object.values(state.buildings)) {
    taken.add(cellKey(building.x, building.y));
  }

  const anchor = state.buildings[COLONY_CENTER_ID];

  const free = (x: number, y: number): boolean => spotFree(state, taken, x, y);
  const freeSpot = (withRoad: boolean): { x: number; y: number } =>
    ringSpot(state, taken, anchor, withRoad);
  const placeAt = (
    type: PlacerType | "gatheringHut",
    spot: { x: number; y: number },
    withRoad: boolean,
    roadCell?: { x: number; y: number },
  ): void => writeBuilding(state, taken, type, spot, withRoad, roadCell);

  return {
    free,
    place: (type, withRoad) => placeAt(type, freeSpot(withRoad), withRoad),
    /**
     * The huts follow their grounds immediately, BEFORE the houses: measured on
     * the shipped board, ten residences placed first took every free cell
     * around the grounds and the opening shipped zero huts — the band starved
     * on +1/tick. Where each plot is (ground, hut, path, one ground per hut) is
     * `planForagingGrounds`' decision; this only applies it, in that order.
     */
    placeGround(ground) {
      const spot = { x: ground.hutX, y: ground.hutY };
      if (!free(spot.x, spot.y)) return;
      taken.add(cellKey(spot.x, spot.y));
      placeAt("gatheringHut", spot, true, { x: ground.roadX, y: ground.roadY });
    },
  };
}

export function composeD2Colony(state: GameState): void {
  const placer = createPlacer(state);
  // The larder first: grounds are seeded before anything else, so the
  // settlement grows around them instead of covering them (Step152).
  for (const ground of seedForagingGrounds(state)) placer.placeGround(ground);
  for (let i = 0; i < D2_OPENING.residences; i++) placer.place("residence", false);
  for (let i = 0; i < D2_OPENING.wells; i++) placer.place("well", true);
  // No workshop at day 0 (2026-12-04): Age 1 is the stone age and sawing is an
  // Age-2 act. The shops were not only free, they were the only plank source,
  // so the opening is what made the « usine » unavoidable.
  //
  // Step083 added a park to absorb the two unstaffed shops' emission (2/tick,
  // since emission is not gated on staffing). Day 0 now emits nothing, and the
  // park stays for its other half: it regrows an adjacent wood cell 1/tick,
  // which is the stone age's fuel. A park needs no road: absorption and
  // regrowth are pure adjacency, so no road cell is spent on it.
  for (let i = 0; i < D2_OPENING.parks; i++) placer.place("park", false);

  state.population = D2_OPENING.population;
  state.resources.food = D2_OPENING.food;
  state.resources.water = D2_OPENING.water;
  state.resources.wood = D2_OPENING.wood;
  state.resources.planks = D2_OPENING.planks;
}
