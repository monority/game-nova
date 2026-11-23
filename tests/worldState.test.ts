import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { createWorld, isBlocked } from "@/domain/world/world.js";
import { addMoney } from "@/domain/resource/resource.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { freeCell } from "./helpers.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";

const CONFIG = { seed: "test-seed", width: 24, height: 24 };

function freshState(): GameState {
  return createInitialState(CONFIG);
}

describe("world generation (ADR-005)", () => {
  it("explicit blocked cells are honored and normalized/deduped", () => {
    // 4x4 → floor(16 * 0.06) = 0 seeded obstacles: only explicit cells exist.
    const world = createWorld({
      ...CONFIG,
      width: 4,
      height: 4,
      blockedCells: [cellKey(1, 1), cellKey(1, 1), cellKey(2, 2)],
    });
    expect(isBlocked(world, 1, 1)).toBe(true);
    expect(isBlocked(world, 2, 2)).toBe(true);
    expect(Object.keys(world.blockedCells).length).toBe(2);
  });

});

describe("canonical state", () => {
  it("day-0 ships the D2 colony: 10 pop, housing, producers, workshops", () => {
    const state = freshState();
    expect(state.population).toBe(10);
    const count = (t: string): number =>
      Object.values(state.buildings).filter((b) => b.type === t).length;
    expect(count("residence")).toBe(10);
    expect(count("farm")).toBe(5);
    expect(count("well")).toBe(5);
    expect(count("workshop")).toBe(2);
    // Step083: one park pays for the two unstaffed shops' emission.
    expect(count("park")).toBe(1);
    // functioning colony: everything operational, workplaces road-adjacent.
    // The total is pinned so the loop cannot walk an empty list: 23 buildings
    // counted above plus the colony center.
    const all = Object.values(state.buildings);
    expect(all).toHaveLength(24);
    for (const b of all) {
      expect(b.status).toBe("operational");
    }
  });

  it("grows the day-0 settlement around its Colony Center", () => {
    // Fixed 2026-11-22: the colony used to scan from the board's top-left
    // corner, which put every building in the two top rows, 24 cells from the
    // anchor. With the whole board framed, that read as a far-off strip.
    const state = freshState();
    const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter");
    if (!center) throw new Error("day 0 has no Colony Center");
    const others = Object.values(state.buildings).filter((b) => b.type !== "colonyCenter");
    expect(others).toHaveLength(23);
    for (const b of others) {
      const ring = Math.max(Math.abs(b.x - center.x), Math.abs(b.y - center.y));
      expect(ring).toBeLessThanOrEqual(5);
    }
    // The compact block must still leave every workplace a road cell to stand on.
    const roads = new Set(Object.values(state.roads).flatMap((r) => r.cells));
    const workplaces = others.filter((b) => BUILDING_DEFINITIONS[b.type].jobCapacity > 0);
    expect(workplaces).toHaveLength(12);
    for (const b of workplaces) {
      const adjacent = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => roads.has(cellKey(b.x + (dx ?? 0), b.y + (dy ?? 0))));
      expect(adjacent).toBe(true);
    }
  });
});

describe("empty opening (?empty=1)", () => {
  it("ships the anchor alone and admits the first colonist from a residence", () => {
    const state = createInitialState(CONFIG, { opening: "empty" });
    const buildings = Object.values(state.buildings);
    expect(buildings.map((b) => b.type)).toEqual(["colonyCenter"]);
    expect(Object.keys(state.roads)).toHaveLength(0);
    expect(state.population).toBe(0);
    // The D3 grants stay: 0 planks would close the loop before the first move.
    expect(state.resources.planks).toBe(12);
    expect(state.resources.food).toBe(60);
    expect(state.resources.water).toBe(40);
    expect(state.resources.money).toBe(100);

    // The admission law is the growth mechanism: one residence, one colonist.
    const cell = freeCell(state);
    expect(applyCommand(state, { kind: "placeBuilding", type: "residence", x: cell.x, y: cell.y }).ok).toBe(true);
    stepTicks(state, 5);
    expect(state.population).toBe(1);
  });

  it("holds at two colonists with one farm and one well", () => {
    const state = createInitialState(CONFIG, { opening: "empty" });
    const build = (command: Parameters<typeof applyCommand>[1]) => {
      expect(applyCommand(state, command).ok).toBe(true);
    };
    build({ kind: "placeBuilding", type: "residence", x: 0, y: 0 });
    build({ kind: "placeBuilding", type: "residence", x: 1, y: 0 });
    build({ kind: "placeRoads", cells: ["3,0"] });
    build({ kind: "placeBuilding", type: "farm", x: 2, y: 0 });
    build({ kind: "placeRoads", cells: ["5,0"] });
    build({ kind: "placeBuilding", type: "well", x: 4, y: 0 });

    stepTicks(state, 60);
    expect(state.population).toBe(2);
    const settledFood = state.resources.food;
    const settledWater = state.resources.water;
    expect(settledFood).toBeGreaterThan(10);
    expect(settledWater).toBeGreaterThan(10);

    // The start is a plateau, not a slow death: two more minutes of play
    // neither starve nor dehydrate the colony that kit was built on.
    stepTicks(state, 240);
    expect(state.population).toBe(2);
    expect(state.resources.food).toBeGreaterThanOrEqual(settledFood - 10);
    expect(state.resources.water).toBeGreaterThan(0);
  });
});

describe("fixed tick (ADR-002)", () => {
  it("simulation is deterministic: same state + ticks → same state", () => {
    const a = freshState();
    const b = freshState();
    stepTicks(a, 10);
    stepTicks(b, 10);
    expect(b).toEqual(a);
  });
});

describe("resource clamping", () => {
  it("addMoney never drives the treasury negative", () => {
    const state = freshState();
    state.resources.money = 3;
    addMoney(state.resources, -10);
    expect(state.resources.money).toBe(0);
    addMoney(state.resources, 7);
    expect(state.resources.money).toBe(7);
  });
});
