import { D2_OPENING, START_KIT } from "@/content/openings.js";
import { cellKey } from "@/domain/shared/cells.js";
import { COLONY_CENTER_ID, type Building } from "@/domain/building/building.js";
import type { GameState, Opening } from "./state.js";
import { composeD2Colony, seedForagingGrounds } from "./opening.js";

/**
 * The day-0 colony: where the anchor stands and what each opening grants.
 *
 * `state.ts` declares the shape and builds a canonical, empty state; the
 * opening is a separate job because it has three variants with their own
 * doctrine (the D2 colony, the bare board, the Step167 village) and because
 * every number here is a promise to the player rather than a law of the
 * simulation. Keeping it out of the state file also keeps the constructor
 * readable: resolve the facts, then compose the board.
 */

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
        wood: 0,
      };
      state.buildings[COLONY_CENTER_ID] = anchor;
      return;
    }
  }
  throw new Error("world has no buildable cell for the Colony Center");
}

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

/** Compose the board for the chosen opening, on a state that already exists. */
export function composeOpening(state: GameState, opening: Opening | undefined): void {
  // The village owns no anchor: the player places it (Step167). Every read of
  // the anchor is guarded, so the ticks before the pose simply produce nothing.
  if (opening !== "village") prePlaceColonyCenter(state);
  if (opening === "empty") grantEmptyOpening(state);
  else if (opening === "village") grantVillageOpening(state);
  else composeD2Colony(state);
}
