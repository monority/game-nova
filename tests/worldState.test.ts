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
    // Step152 (2026-12-04): the Stone Age ships NO farm. Five gathering huts
    // stand on five foraging grounds instead — the farm is what the player
    // buys, so the opening must not hand it over.
    expect(count("farm")).toBe(0);
    expect(count("gatheringHut")).toBe(5);
    expect(Object.keys(state.foodDeposits)).toHaveLength(5);
    expect(count("well")).toBe(5);
    // Age 1 is the stone age (2026-12-04): the opening ships NO workshop, and
    // no planks — the workshop is what unlocks at Age 2.
    expect(count("workshop")).toBe(0);
    expect(state.resources.planks).toBe(0);
    // Step083 added a park to absorb the two unstaffed shops; the shops are
    // gone, so the park is kept for its other half (regrowth) and emits nothing
    // to pay for. One park, unchanged.
    expect(count("park")).toBe(1);
    // functioning colony: everything operational, workplaces road-adjacent.
    // The total is pinned so the loop cannot walk an empty list: 21 buildings
    // counted above (10 houses, 5 huts, 5 wells, 1 park) plus the center.
    const all = Object.values(state.buildings);
    expect(all).toHaveLength(22);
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
    expect(others).toHaveLength(21);
    for (const b of others) {
      const ring = Math.max(Math.abs(b.x - center.x), Math.abs(b.y - center.y));
      // 6 since Step152: the opening carries five grounds and five hut roads
      // (15 cells) around the anchor, so the outermost residence sits one ring
      // further out. Still "around its Colony Center", never a far-off strip.
      expect(ring).toBeLessThanOrEqual(6);
    }
    // The compact block must still leave every workplace a road cell to stand on.
    const roads = new Set(Object.values(state.roads).flatMap((r) => r.cells));
    const workplaces = others.filter((b) => BUILDING_DEFINITIONS[b.type].jobCapacity > 0);
    // Five huts + five wells: the two workshops are no longer part of day 0.
    expect(workplaces).toHaveLength(10);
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
    // The grant is timber now (2026-12-04): 0 wood would close the loop before
    // the first move just as 0 planks did, and Age 1 has no money at all.
    expect(state.resources.wood).toBe(20);
    expect(state.resources.planks).toBe(0);
    expect(state.resources.food).toBe(60);
    expect(state.resources.water).toBe(40);
    expect(state.resources.money).toBe(0);

    // Step169 : l'admission suit les LITS, pas un colon par maison — une
    // maison de l'âge 1 en ouvre quatre, donc quatre bouches en quatre ticks
    // (une par tick, la jauge partant pleine).
    const cell = freeCell(state);
    expect(applyCommand(state, { kind: "placeBuilding", type: "residence", x: cell.x, y: cell.y }).ok).toBe(true);
    stepTicks(state, 5);
    expect(state.population).toBe(4);
  });

  it("holds at eight colonists with two houses, one farm and one well", () => {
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
    // Step167-bis : une ferme nourrit 10 bouches et un puits en abreuve 10 ;
    // deux maisons dorment huit. Le plafond est le lit, pas la survie.
    expect(state.population).toBe(8);
    const settledFood = state.resources.food;
    const settledWater = state.resources.water;
    expect(settledFood).toBeGreaterThan(10);
    expect(settledWater).toBeGreaterThan(10);

    // The start is a plateau, not a slow death: two more minutes of play
    // neither starve nor dehydrate the colony that kit was built on.
    stepTicks(state, 240);
    expect(state.population).toBe(8);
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
