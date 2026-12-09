import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import type { GameState } from "@/domain/simulation/state.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";
import {
  BENCH_MAPS,
  depositRegrows,
  parkBuildOrder,
  parkCovers,
  playGame,
  SHIPPED_TUNING,
  tryBuildPark,
  type BuildEvent,
  type ParkPlacement,
  type ParkPriority,
} from "./selfplay.governor.js";

/**
 * Step128 — le parc doit couvrir un gisement distinct.
 *
 * La règle testée est une politique de JOUEUR : `parkBuildOrder` ne lit que
 * l'état (quels gisements existent, quel bâtiment les borde) et `tryBuildPark`
 * n'émet que les commandes que le joueur émettait déjà. Aucune règle du jeu
 * n'est lue pour décider, aucune n'est modifiée.
 *
 * Géométrie : `A = (12,4)` et `B = (3,3)` reproduisent la carte `far` — `A`
 * trie avant `B` comme chaîne, donc `first` va toujours à `A`. Un camp en
 * `(13,4)` dessert `A`, un camp en `(4,3)` dessert `B`.
 */

const A = { x: 12, y: 4, amount: 40 };
const B = { x: 3, y: 3, amount: 60 };

function board(wood: Array<{ x: number; y: number; amount: number }>): GameState {
  const state = stockedState({
    seed: "park-distinct",
    width: 16,
    height: 16,
    woodDeposits: wood,
    stoneDeposits: [{ x: 0, y: 15, amount: 60 }],
  });
  stripToAnchor(state);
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

/**
 * A park the environment phase actually runs: the game skips anything
 * `isActive` rejects, and a freshly placed park is still under construction.
 * The two fields are the ones the game writes when the works finish.
 */
function placePark(state: GameState, x: number, y: number): void {
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "park", x, y }));
  const park = Object.values(state.buildings).find(
    (b) => b.type === "park" && b.x === x && b.y === y,
  );
  if (!park) throw new Error("park not placed");
  park.status = "operational";
  park.constructionTicksLeft = 0;
}

/** Orthogonal wood keys around a cell, in canonical order. */
function woodAround(state: GameState, x: number, y: number): string[] {
  return Object.keys(state.woodDeposits)
    .filter((key) => {
      const [dx = 0, dy = 0] = key.split(",").map(Number);
      return Math.abs(x - dx) + Math.abs(y - dy) === 1;
    })
    .sort();
}

const parks = (state: GameState) => Object.values(state.buildings).filter((b) => b.type === "park");

const FAR = BENCH_MAPS.find((m) => m.name === "far")?.config;
if (!FAR) throw new Error("the `far` bench map must exist");

const WINDOW = 400;

function play(parkPriority: ParkPriority, parkPlacement: ParkPlacement): BuildEvent[] {
  const trace: BuildEvent[] = [];
  playGame({
    stopEarly: false,
    housingCap: 24,
    growthCap: 24,
    config: FAR,
    tickBudget: WINDOW,
    campCap: 2,
    tuning: SHIPPED_TUNING,
    toolPolicy: "guard",
    toolReserveLeadTicks: 3,
    parkPriority,
    parkPlacement,
    buildTrace: trace,
  });
  // Le tick 0 est la colonie de départ (son parc de Step083), pas une
  // construction du joueur. Le reste EST une décision de la partie : l'ouverture
  // de pierre pose ses camps aux ticks 1 et 4, donc le filtre `tick > 100`
  // d'avant ne laissait plus rien passer (mesuré le 2026-12-05).
  return trace.filter((e) => e.tick > 0);
}

const campsOf = (trace: BuildEvent[]) => trace.filter((e) => e.type === "lumberCamp");
const parksOf = (trace: BuildEvent[]) => trace.filter((e) => e.type === "park");

describe("Step128 park placement", () => {
  it("visits first a pile a camp serves and no park covers", () => {
    // Only `B` is served: `first` (canonical string order) still starts at `A`.
    const state = board([A, B]);
    placeCamp(state, 4, 3, [5, 3]);
    expect(parkBuildOrder(state, state.woodDeposits, "first")).toEqual(["12,4", "3,3"]);
    expect(parkBuildOrder(state, state.woodDeposits, "distinct")).toEqual(["3,3", "12,4"]);
  });

  it("demotes a pile a park already covers", () => {
    // `A` is served by a camp but already covered by a park: a second park
    // there would regenerate nothing new.
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    expect(parkCovers(state, "12,4")).toBe(true);
    expect(parkBuildOrder(state, state.woodDeposits, "distinct")).toEqual(["3,3", "12,4"]);
  });

  it("falls back to the canonical order when every pile is covered", () => {
    // Explicit fallback: the last tier IS `first`, so a covered board cannot
    // make the policy refuse a park the old player would have paid for.
    const state = board([A, B]);
    placePark(state, 12, 5);
    placePark(state, 4, 3);
    expect(parkCovers(state, "12,4")).toBe(true);
    expect(parkCovers(state, "3,3")).toBe(true);
    const distinct = parkBuildOrder(state, state.woodDeposits, "distinct");
    expect(distinct).toEqual(parkBuildOrder(state, state.woodDeposits, "first"));
    expect(distinct).toEqual(["12,4", "3,3"]);
  });

  it("counts a resting park as coverage, never as regrowth", () => {
    // The two notions Step128 had to keep apart: coverage is any park, regrowth
    // needs an ACTIVE one. A sleeping park still blocks a second park, and the
    // pile it borders is not regrowing.
    const state = board([A, B]);
    placeCamp(state, 13, 4, [14, 4]);
    placePark(state, 12, 5);
    const park = parks(state)[0];
    if (!park) throw new Error("the park must exist");
    park.active = false;
    expect(parkCovers(state, "12,4")).toBe(true);
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(false);
    // Awake, the very same park does regrow the pile: the difference is the
    // park's state, not the pile's.
    park.active = true;
    expect(depositRegrows(state, state.woodDeposits, "12,4")).toBe(true);
  });

  it("puts the park itself next to the uncovered pile", () => {
    // Two identical boards: `first` spends the park on the canonical pile,
    // `distinct` on the pile nothing covers yet.
    const first = board([A, B]);
    placeCamp(first, 13, 4, [14, 4]);
    placePark(first, 11, 4); // `A` covered: `first` must still go to `A`
    expect(tryBuildPark(first, "first")).toBe(true);
    const firstBuilt = parks(first)
      .map((b) => cellKey(b.x, b.y))
      .sort();
    expect(firstBuilt).toEqual(["11,4", "12,5"]);
    expect(woodAround(first, 12, 5)).toEqual(["12,4"]);

    const distinct = board([A, B]);
    placeCamp(distinct, 13, 4, [14, 4]);
    placePark(distinct, 11, 4);
    expect(tryBuildPark(distinct, "distinct")).toBe(true);
    const distinctPark = parks(distinct).find((b) => !(b.x === 11 && b.y === 4));
    if (!distinctPark) throw new Error("the distinct park must be placed");
    expect(woodAround(distinct, distinctPark.x, distinctPark.y)).toEqual(["3,3"]);
  });

  it("falls back to the canonical cells when the served pile has no second neighbour", () => {
    // Step128 measured its difference on a board where `A` had a free
    // orthogonal cell left after the camp. The stone-age opening (2026-12-05,
    // porte de pierre) fills the board differently: the camps take `(13,4)` and
    // `(4,3)`, the parks go to `(12,5)` at t50 and `(3,4)` at t51 (t45 before
    // the Step167-bis yields), and no second park has a
    // free edge on a pile in the 400-tick window — the `distinct` tiers all
    // fall through to the canonical order and the two placements produce the
    // same trace. The preference itself is pinned above, on boards it can
    // still act on.
    const reference = play("park-before-camp", "first");
    const candidate = play("park-before-camp", "distinct");
    const referenceParks = parksOf(reference).slice(0, 2);
    const candidateParks = parksOf(candidate).slice(0, 2);

    expect(referenceParks.map((p) => [p.tick, p.x, p.y, p.deposits])).toEqual([
      [50, 12, 5, ["12,4"]],
      [51, 3, 4, ["3,3"]],
    ]);
    expect(candidateParks).toEqual(referenceParks);
    // The first camp is decided before any park and cannot move.
    expect(campsOf(candidate)[0]).toEqual(campsOf(reference)[0]);
  });

  it("is deterministic and echoes the placement it really read", () => {
    expect(play("shipped", "distinct")).toEqual(play("shipped", "distinct"));
    const played = playGame({
      stopEarly: false,
      housingCap: 24,
      growthCap: 24,
      config: FAR,
      tickBudget: 200,
      campCap: 2,
      tuning: SHIPPED_TUNING,
      toolPolicy: "guard",
      toolReserveLeadTicks: 3,
      parkPriority: "shipped",
      parkPlacement: "distinct",
    });
    expect(played.parkPlacement).toBe("distinct");
    expect(played.parkPriority).toBe("shipped");
    expect(played.depositPolicy).toBe("spread");
  });

  it("never builds a park before the first camp, whichever placement it uses", () => {
    for (const placement of ["first", "distinct"] as const) {
      const trace = play("shipped", placement);
      const firstCamp = campsOf(trace)[0];
      expect(firstCamp).toBeDefined();
      for (const park of parksOf(trace)) expect(park.tick).toBeGreaterThan(firstCamp!.tick);
    }
  });

  it("keeps every camp when the parks come after them", () => {
    // `shipped` builds both camps before the first park, so a park policy cannot
    // move a camp there — the planning is the same, only the parks' cells move.
    const first = campsOf(play("shipped", "first"));
    const distinct = campsOf(play("shipped", "distinct"));
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(distinct.slice(0, 2)).toEqual(first.slice(0, 2));
  });
});
