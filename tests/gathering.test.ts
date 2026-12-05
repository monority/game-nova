import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { mustOk, neighborsOf } from "./helpers.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { isLeanSeason } from "@/domain/season/season.js";
import { FOOD_PER_FARM_PER_TICK } from "@/domain/production/production.js";
import {
  FOOD_PER_GATHERING_HUT_PER_TICK,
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

/** A bare colony with one working hut on one ground, no mouths to feed. */
function hutOnGround(): { state: GameState; groundKey: string } {
  const state = createInitialState(CONFIG, { opening: "empty" });
  state.population = 0;
  state.resources.food = 0;
  const groundKey = aGround(state);
  const spot = spotNextTo(state, groundKey);
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "gatheringHut", x: spot.x, y: spot.y }));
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
    expect(FOOD_PER_GATHERING_HUT_PER_TICK).toBe(2);
    expect(FOOD_PER_FARM_PER_TICK).toBe(3);
    expect(FOOD_PER_GATHERING_HUT_PER_TICK).toBeLessThan(FOOD_PER_FARM_PER_TICK);
  });

  it("takes 2 food from its ground and puts it in the granary", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    const before = deposit.remaining;

    expect(produceGatheredFood(state)).toBe(2);
    expect(state.resources.food).toBe(2);
    expect(deposit.remaining).toBe(before - 2);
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

  it("keeps its bushes in winter and germinates twice as slowly", () => {
    const { state, groundKey } = hutOnGround();
    const deposit = state.foodDeposits[groundKey];
    if (!deposit) throw new Error("ground vanished");
    deposit.remaining = 10;

    state.tick = 45; // winter starts at 45 with four 15-tick seasons
    expect(isLeanSeason(state.tick)).toBe(true);
    // The ground LOSES nothing to the weather (owner 2026-12-04): the bush
    // stays, it just takes four ticks to put a unit back instead of two.
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(10);
    state.tick = 46;
    expect(regrowFoodGrounds(state)).toBe(0);
    expect(deposit.remaining).toBe(10);
    state.tick = 48;
    expect(regrowFoodGrounds(state)).toBe(1);
    expect(deposit.remaining).toBe(11);
  });
});
