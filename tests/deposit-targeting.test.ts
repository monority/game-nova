import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import type { GameState } from "@/domain/simulation/state.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";
import {
  depositBuildOrder,
  depositRegrows,
  tryBuildNearDeposit,
} from "./selfplay.governor.js";

/**
 * Step125 — the scripted player's deposit targeting, pinned on boards whose
 * answer is known by hand.
 *
 * The rule under test is a PLAYER rule: `depositBuildOrder` only reads the
 * state (which deposits exist, which camp stands where) and `tryBuildNearDeposit`
 * only issues the same commands the player always issued. Nothing here goes
 * through `src/`, and nothing here can move a game rule.
 *
 * Geometry: `A = (12,4)` and `B = (3,3)` reproduce the `far` layout Step124
 * diagnosed — A sorts before B as a string, so the old player always went to A
 * first. A camp at `(13,4)` serves A; a camp at `(4,3)` serves B.
 */

const A = { x: 12, y: 4, amount: 40 };
const B = { x: 3, y: 3, amount: 60 };

function board(wood: Array<{ x: number; y: number; amount: number }>): GameState {
  const state = stockedState({
    seed: "deposit-targeting",
    width: 16,
    height: 16,
    woodDeposits: wood,
    stoneDeposits: [{ x: 0, y: 15, amount: 60 }],
  });
  stripToAnchor(state);
  // Controllable geometry: no seeded obstacle, every cell free unless a test
  // blocks it.
  state.world.blockedCells = {};
  state.population = 0;
  state.resources.money = 10000;
  state.resources.planks = 500;
  state.resources.stone = 500;
  state.resources.water = 500;
  return state;
}

function placeCamp(state: GameState, x: number, y: number, road: [number, number]): void {
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road[0], road[1])] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "lumberCamp", x, y }));
}

function campCells(state: GameState): string[] {
  return Object.values(state.buildings)
    .filter((b) => b.type === "lumberCamp")
    .map((b) => cellKey(b.x, b.y));
}

/**
 * A park the environment phase will actually run: `updateEnvironment` skips
 * anything `isActive` rejects, and a freshly placed park is still under
 * construction. The two fields are the ones the game itself sets when the
 * works finish (`composeD2Colony` writes the same pair for the day-0 park).
 */
function placePark(state: GameState, x: number, y: number): string {
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "park", x, y }));
  const park = Object.values(state.buildings).find(
    (b) => b.type === "park" && b.x === x && b.y === y,
  );
  if (!park) throw new Error("park not placed");
  park.status = "operational";
  park.constructionTicksLeft = 0;
  return park.id;
}

describe("Step125 deposit targeting", () => {
  it("prefers a deposit no camp serves over the canonical first one", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]); // serves A only
    // `first` is the Step032–124 order: the string sort the report diagnosed.
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "first")).toEqual([
      "12,4",
      "3,3",
    ]);
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread")).toEqual([
      "3,3",
      "12,4",
    ]);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "spread"),
    ).toBe(true);
    expect(campCells(state)).toContain("4,3");
    expect(campCells(state)).not.toContain("11,4");
  });

  it("falls back to the canonical order when every deposit is already served", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placeCamp(state, 4, 3, [5, 3]);
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread")).toEqual([
      "12,4",
      "3,3",
    ]);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "spread"),
    ).toBe(true);
    // The canonical scan resumes: the next free cell of A, exactly as before.
    expect(campCells(state)).toContain("11,4");
  });

  it("falls back when the unserved deposit has no admissible neighbour", () => {
    const state = board([A, B]);
    for (const [x, y] of [
      [4, 3],
      [2, 3],
      [3, 4],
      [3, 2],
    ] as Array<[number, number]>) {
      state.world.blockedCells[cellKey(x, y)] = true;
    }
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "spread"),
    ).toBe(true);
    expect(campCells(state)).toContain("13,4");
    expect(campCells(state)).not.toContain("4,3");
  });

  it("is deterministic and keeps every deposit exactly once", () => {
    const state = board([A, B]);
    const once = depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread");
    const twice = depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread");
    expect(twice).toEqual(once);
    expect([...once].sort()).toEqual(["12,4", "3,3"]);
    expect(new Set(once).size).toBe(once.length);

    // Insertion order of the deposit record must not leak into the scan.
    const reversed: GameState["woodDeposits"] = {};
    for (const key of ["3,3", "12,4"]) reversed[key] = state.woodDeposits[key]!;
    expect(depositBuildOrder(state, reversed, "lumberCamp", "spread")).toEqual([
      "12,4",
      "3,3",
    ]);
    expect(depositBuildOrder(state, reversed, "lumberCamp", "first")).toEqual([
      "12,4",
      "3,3",
    ]);
  });

  it("never builds on a blocked cell, a deposit or an occupied cell", () => {
    const state = board([A, B]);
    const blocked: Array<[number, number]> = [
      [4, 3],
      [2, 3],
      [3, 4],
      [3, 2],
      [13, 4],
      [11, 4],
      [12, 5],
      [12, 3],
    ];
    for (const [x, y] of blocked) state.world.blockedCells[cellKey(x, y)] = true;
    const before = campCells(state);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "spread"),
    ).toBe(false);
    expect(campCells(state)).toEqual(before);
    // No road was paid either: the scan only lays one next to a legal cell.
    expect(Object.keys(state.roads)).toHaveLength(0);
  });

  it("keeps the old placement when the preference does not apply", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "first")).toEqual(
      Object.keys(state.woodDeposits).sort(),
    );
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "first"),
    ).toBe(true);
    expect(campCells(state)).toContain("11,4");
    expect(campCells(state)).not.toContain("4,3");

    // One deposit: `spread` and `first` are the same plan, by construction.
    const single = board([A]);
    expect(depositBuildOrder(single, single.woodDeposits, "lumberCamp", "spread")).toEqual(
      depositBuildOrder(single, single.woodDeposits, "lumberCamp", "first"),
    );
    expect(
      tryBuildNearDeposit(single, "lumberCamp", single.woodDeposits, true, 20, "spread"),
    ).toBe(true);
    expect(campCells(single)).toEqual(["13,4"]);
  });
});

/**
 * Step126 — sharing a pile only when a park regrows it.
 *
 * The predicate is the GAME's: a park must be orthogonal (`regrowAdjacent`
 * only reads those), ACTIVE (`updateEnvironment` skips the rest), and the
 * resource must be wood (the environment phase writes `woodDeposits` and never
 * `stoneDeposits`). Nothing here reads the future, a price, or a distance.
 */
describe("Step126 regrowth-aware deposit targeting", () => {
  it("shares a served pile that an active park regrows", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]); // serves A
    placePark(state, 12, 5); // orthogonal to A, the cell `far` spent on a camp
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(true);
    expect(depositRegrows(state, state.woodDeposits, "3,3")).toBe(false);
    expect(
      depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware"),
    ).toEqual(["12,4", "3,3"]);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "regrowth-aware"),
    ).toBe(true);
    // A is served again instead of opening B — the arbitrage Step126 measures.
    expect(campCells(state)).toContain("11,4");
    expect(campCells(state)).not.toContain("4,3");
  });

  it("falls back to the unserved pile when no park tends the served one", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    expect(
      depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware"),
    ).toEqual(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread"));
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "regrowth-aware"),
    ).toBe(true);
    expect(campCells(state)).toContain("4,3");
  });

  it("ignores a park that is not active", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    const park = placePark(state, 12, 5);
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: park, active: false }));
    // Adjacent, standing, and still not tending anything: the environment
    // phase skips an inactive park, so the pile is not regrowing.
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(false);
    expect(
      depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware"),
    ).toEqual(["3,3", "12,4"]);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "regrowth-aware"),
    ).toBe(true);
    expect(campCells(state)).toContain("4,3");
  });

  it("ignores a park around stone: no stone ever regrows", () => {
    const state = board([A, B]);
    // Step179 : la carrière demande Maçonnerie. Le sujet de ce cas est le
    // ciblage du gisement, pas la recherche ; on paie donc la techno d'abord,
    // comme le ferait un joueur.
    mustOk(applyCommand(state, { kind: "researchTech", techId: "masonry" }));
    placePark(state, 1, 15); // orthogonal to the stone seed at (0,15)
    const stoneCamp = tryBuildNearDeposit(
      state,
      "quarry",
      state.stoneDeposits,
      true,
      20,
      "regrowth-aware",
    );
    expect(stoneCamp).toBe(true);
    expect(depositRegrows(state, state.stoneDeposits, "0,15")).toBe(false);
    // The quarry order is `spread`'s: one pile there, so the same cell as
    // before, and the park cell is not built on.
    expect(
      depositBuildOrder(state, state.stoneDeposits, "quarry", "regrowth-aware"),
    ).toEqual(depositBuildOrder(state, state.stoneDeposits, "quarry", "spread"));
    const quarry = Object.values(state.buildings).find((b) => b.type === "quarry");
    expect(`${quarry?.x},${quarry?.y}`).not.toBe("1,15");
  });

  it("counts a full pile: the park is what makes it a source again", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    // At capacity, regrowth has nothing to add THIS tick — but the pile is
    // tended, and a camp that cuts it makes room again next tick. Reading
    // "room now" would make the decision flip on the clip's state instead of
    // on the park's position, which is what the law actually fixes.
    const pile = state.woodDeposits["12,4"]!;
    pile.remaining = pile.capacity;
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(true);
    expect(
      depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware"),
    ).toEqual(["12,4", "3,3"]);
  });

  it("shares no pile when the tended one has no admissible cell", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    for (const [x, y] of [
      [11, 4],
      [12, 3],
    ] as Array<[number, number]>) {
      state.world.blockedCells[cellKey(x, y)] = true;
    }
    // A is full of camp, park and obstacle: the preference cannot be used and
    // the scan resumes on the unserved pile, exactly like `spread`.
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "regrowth-aware"),
    ).toBe(true);
    expect(campCells(state)).toContain("4,3");
  });

  it("never builds on the park's own cell", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    for (const [x, y] of [
      [11, 4],
      [12, 3],
    ] as Array<[number, number]>) {
      state.world.blockedCells[cellKey(x, y)] = true;
    }
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "regrowth-aware"),
    ).toBe(true);
    expect(campCells(state)).not.toContain("12,5");
    // The park still stands, and it still regrows the pile it was built for.
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(true);
  });

  it("is deterministic and keeps exactly one of each deposit", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    const once = depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware");
    expect(
      depositBuildOrder(state, state.woodDeposits, "lumberCamp", "regrowth-aware"),
    ).toEqual(once);
    expect([...once].sort()).toEqual(["12,4", "3,3"]);
    expect(new Set(once).size).toBe(once.length);
    // Insertion order of the record still cannot leak into the scan.
    const reversed: GameState["woodDeposits"] = {};
    for (const key of ["3,3", "12,4"]) reversed[key] = state.woodDeposits[key]!;
    expect(
      depositBuildOrder(state, reversed, "lumberCamp", "regrowth-aware"),
    ).toEqual(once);
  });

  it("leaves `first` and `spread` exactly as Step125 pinned them", () => {
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    // Same board, same park: the two existing policies do not read it.
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "first")).toEqual([
      "12,4",
      "3,3",
    ]);
    expect(depositBuildOrder(state, state.woodDeposits, "lumberCamp", "spread")).toEqual([
      "3,3",
      "12,4",
    ]);
    expect(
      tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, "first"),
    ).toBe(true);
    expect(campCells(state)).toContain("11,4");
  });
});
