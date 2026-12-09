import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { mustOk, neighborsOf } from "./helpers.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { isLeanSeason } from "@/domain/season/season.js";
import { FOOD_PER_FARM_PER_TICK } from "@/domain/production/production.js";
import {
  FOOD_HUT_FAR_EFFICIENCY,
  FOOD_HUT_REACH,
  FOOD_PER_GATHERING_HUT_PER_TICK,
  foodHutReachCells,
  gatheringYieldForTick,
  produceGatheredFood,
  regrowFoodGrounds,
} from "@/domain/production/gathering.js";

/**
 * Step152 (owner 2026-12-04): before it has agriculture, a band eats off the
 * LAND. These pins are the whole contract of that law — a hut feeds fewer mouths
 * than a farm, its ground is finite, the land comes back slowly, and winter
 * rots what is left instead of feeding the colony back.
 */

const CONFIG = { seed: "gathering-bench", width: 12, height: 12 } as const;

/** A ground cell the opening seeded (the bare opening seeds them too). */
function aGround(state: GameState): string {
  const key = Object.keys(state.foodDeposits)[0];
  if (key === undefined) throw new Error("the opening seeded no ground");
  return key;
}

/** A free orthogonal neighbour of a ground cell, deposit-free. */
function spotNextTo(state: GameState, key: string): { x: number; y: number } {
  const [xs, ys] = key.split(",");
  const groundX = Number(xs);
  const groundY = Number(ys);
  const taken = new Set(
    Object.values(state.buildings).map((b) => cellKey(b.x, b.y)),
  );
  const spot = neighborsOf(groundX, groundY).find((c) => {
    if (c.x < 0 || c.y < 0 || c.x >= state.world.width || c.y >= state.world.height) return false;
    const neighbourKey = cellKey(c.x, c.y);
    if (state.world.blockedCells[neighbourKey] || taken.has(neighbourKey)) return false;
    return (
      !state.woodDeposits[neighbourKey] &&
      !state.stoneDeposits[neighbourKey] &&
      !state.foodDeposits[neighbourKey]
    );
  });
  if (!spot) throw new Error("no free cell next to the ground");
  return spot;
}

/**
 * Step167-quater: the hut now walks two cells, so a bench that wants to say
 * "this ground's stock" must first empty everything else inside that reach.
 * Otherwise the assertion measures the neighbours and blames the target.
 */
function emptyReachExcept(state: GameState, hut: { x: number; y: number }, keep: string): void {
  for (const cell of foodHutReachCells(hut.x, hut.y)) {
    const key = cellKey(cell.x, cell.y);
    if (key === keep) continue;
    const deposit = state.foodDeposits[key];
    if (!deposit) continue;
    // capacity 0 as well: a neighbour left at 0 with a ceiling would regrow and
    // the regrowth pins would then count units the bench never meant to seed.
    deposit.remaining = 0;
    deposit.capacity = 0;
  }
}

/** A bare colony with one working hut on one ground, no mouths to feed. */
function hutOnGround(): { state: GameState; groundKey: string } {
  const state = createInitialState(CONFIG, { opening: "empty" });
  state.population = 0;
  state.resources.food = 0;
  const groundKey = aGround(state);
  const spot = spotNextTo(state, groundKey);
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x: spot.x, y: spot.y }));
  emptyReachExcept(state, spot, groundKey);
  const hut = Object.values(state.buildings).find((b) => b.type === "gatheringHut");
  if (!hut) throw new Error("hut was not placed");
  hut.status = "operational";
  hut.constructionTicksLeft = 0;
  hut.staffed = true;
  return { state, groundKey };
}

describe("gathering (step 152)", () => {
  it("lays one hut on each ground of the opening, never two on one patch", () => {
    const state = createInitialState({ seed: "gathering-layout", width: 24, height: 24 });
    const huts = Object.values(state.buildings).filter((b) => b.type === "gatheringHut");
    const grounds = Object.keys(state.foodDeposits);
    expect(grounds).toHaveLength(5);
    expect(huts).toHaveLength(5);
    // Measured failure this pins (Step152): two huts shared one patch while
    // another went untouched, and the opening produced 7/tick instead of 11.
    for (const hut of huts) {
      const adjacentGrounds = neighborsOf(hut.x, hut.y).filter(
        (cell) => state.foodDeposits[cellKey(cell.x, cell.y)] !== undefined,
      );
      expect(adjacentGrounds).toHaveLength(1);
    }
    for (const key of grounds) {
      const [xs, ys] = key.split(",");
      const groundX = Number(xs);
      const groundY = Number(ys);
      const serving = huts.filter(
        (hut) => Math.abs(hut.x - groundX) + Math.abs(hut.y - groundY) === 1,
      );
      expect(serving).toHaveLength(1);
    }
  });

  it("feeds fewer mouths per hand than a farm — the farm must stay an upgrade", () => {
    // Step167-ter: une hutte nourrit deux maisons (8), une ferme trois (12).
    expect(FOOD_PER_GATHERING_HUT_PER_TICK).toBe(8);
    expect(FOOD_PER_FARM_PER_TICK).toBe(12);
    expect(FOOD_PER_GATHERING_HUT_PER_TICK).toBeLessThan(FOOD_PER_FARM_PER_TICK);
  });

  it("takes 8 food from its ground and puts it in the granary", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    const before = deposit.remaining;

    expect(produceGatheredFood(state)).toBe(8);
    expect(state.resources.food).toBe(8);
    expect(deposit.remaining).toBe(before - 8);
  });

  it("cannot take what the ground no longer holds (no ex-nihilo)", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    deposit.remaining = 1;

    expect(gatheringYieldForTick(state)).toBe(1);
    expect(produceGatheredFood(state)).toBe(1);
    expect(deposit.remaining).toBe(0);

    // Exhausted ground: the hut holds a worker and brings back nothing.
    expect(gatheringYieldForTick(state)).toBe(0);
    expect(produceGatheredFood(state)).toBe(0);
    expect(state.resources.food).toBe(1);
  });

  it("grows back one unit per cell every other tick, up to its ceiling", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    deposit.remaining = 0;

    state.tick = 4; // even, outside the lean season
    expect(isLeanSeason(state.tick)).toBe(false);
    expect(regrowFoodGrounds(state)).toBe(1);
    expect(deposit.remaining).toBe(1);

    state.tick = 5; // odd: the land has not had its tick yet
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(1);

    deposit.remaining = deposit.capacity;
    state.tick = 6;
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(deposit.capacity);
  });

  it("walks two cells to its grounds — placement is no longer a pixel hunt", () => {
    expect(FOOD_HUT_REACH).toBe(2);
    expect(foodHutReachCells(5, 5)).toHaveLength(12);
    expect(foodHutReachCells(5, 5).every((c) => Math.abs(c.x - 5) + Math.abs(c.y - 5) <= 2)).toBe(
      true,
    );

    const state = createInitialState(CONFIG, { opening: "empty" });
    state.population = 0;
    state.resources.food = 0;
    // One ground, and a hut standing TWO cells away (distance 2): the shipped
    // board used to give this placement 0/tick — the owner's « bizarremment ».
    const groundKey = aGround(state);
    const [gsx, gsy] = groundKey.split(",").map(Number) as [number, number];
    const far = { x: gsx + 2, y: gsy };
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x: far.x, y: far.y }));
    const hut = Object.values(state.buildings).find((b) => b.type === "gatheringHut")!;
    hut.status = "operational";
    hut.constructionTicksLeft = 0;
    hut.staffed = true;
    emptyReachExcept(state, far, groundKey);

    expect(produceGatheredFood(state)).toBe(FOOD_PER_GATHERING_HUT_PER_TICK);
    expect(state.resources.food).toBe(FOOD_PER_GATHERING_HUT_PER_TICK);
  });

  it("shares its basket by distance, and drains no single ground", () => {
    const state = createInitialState(CONFIG, { opening: "empty" });
    state.population = 0;
    state.resources.food = 0;
    // Wipe the opening's grounds and lay two by hand: one adjacent, one two
    // cells away, so the weights are read in the same tick.
    for (const key of Object.keys(state.foodDeposits)) delete state.foodDeposits[key];
    state.foodDeposits[cellKey(3, 4)] = { remaining: 1000, capacity: 1000 };
    state.foodDeposits[cellKey(3, 3)] = { remaining: 1000, capacity: 1000 };
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x: 4, y: 3 }));
    const hut = Object.values(state.buildings).find((b) => b.type === "gatheringHut")!;
    hut.status = "operational";
    hut.constructionTicksLeft = 0;
    hut.staffed = true;

    expect(FOOD_HUT_FAR_EFFICIENCY).toBe(0.75);
    expect(produceGatheredFood(state)).toBe(FOOD_PER_GATHERING_HUT_PER_TICK);
    // Adjacent weighs 1, far weighs 0.75: 8 units split 5 / 3, both grounds
    // drawn at once instead of one being drunk dry.
    expect(state.foodDeposits[cellKey(3, 3)]?.remaining).toBe(1000 - 5);
    expect(state.foodDeposits[cellKey(3, 4)]?.remaining).toBe(1000 - 3);
  });

  it("reaches nothing three cells out", () => {
    const state = createInitialState(CONFIG, { opening: "empty" });
    state.population = 0;
    state.resources.food = 0;
    for (const key of Object.keys(state.foodDeposits)) delete state.foodDeposits[key];
    state.foodDeposits[cellKey(3, 3)] = { remaining: 1000, capacity: 1000 };
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x: 6, y: 3 }));
    const hut = Object.values(state.buildings).find((b) => b.type === "gatheringHut")!;
    hut.status = "operational";
    hut.constructionTicksLeft = 0;
    hut.staffed = true;

    expect(gatheringYieldForTick(state)).toBe(0);
    expect(produceGatheredFood(state)).toBe(0);
  });

  it("never promises the same ground to two huts", () => {
    const state = createInitialState(CONFIG, { opening: "empty" });
    state.population = 0;
    state.resources.food = 0;
    for (const key of Object.keys(state.foodDeposits)) delete state.foodDeposits[key];
    // A patch of 5 that BOTH huts can walk to. Measured before Step167-
    // quinquies: the forecast summed each hut's plan apart and announced 10.
    state.foodDeposits[cellKey(5, 5)] = { remaining: 5, capacity: 9 };
    for (const [x, y] of [
      [5, 4],
      [4, 5],
    ] as const) {
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x, y }));
    }
    for (const hut of Object.values(state.buildings)) {
      if (hut.type !== "gatheringHut") continue;
      hut.status = "operational";
      hut.constructionTicksLeft = 0;
      hut.staffed = true;
    }

    const forecast = gatheringYieldForTick(state);
    const harvested = produceGatheredFood(state);
    expect(forecast).toBe(5);
    expect(harvested).toBe(forecast);
    expect(state.foodDeposits[cellKey(5, 5)]?.remaining).toBe(0);
  });

  it("keeps its bushes in winter and germinates twice as slowly", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    deposit.remaining = 10;

    state.tick = 90; // winter starts at 90 with four 30-tick seasons (Step167-quater)
    expect(isLeanSeason(state.tick)).toBe(true);
    // The ground LOSES nothing to the weather (owner 2026-12-04): the bush
    // stays, it just takes four ticks to put a unit back instead of two.
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(10);
    state.tick = 91;
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(10);
    state.tick = 92;
    expect(regrowFoodGrounds(state)).toBe(1);
    expect(deposit.remaining).toBe(11);
  });
});
