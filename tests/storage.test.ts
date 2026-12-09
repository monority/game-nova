import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { clampStorage, foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { freeCell, mustOk, stripToAnchor , stockedState} from "./helpers.js";

const CONFIG = { seed: "storage-test", width: 16, height: 16 };

function freshState(): GameState {
  return stockedState(CONFIG);
}

/** Funded isolated colony, then an operational warehouse (2-tick build). */
function placeWarehouse(state: GameState): string {
  stripToAnchor(state);
  state.resources.money = 1000;
  state.resources.planks = 10;
  const spot = freeCell(state);
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "warehouse", x: spot.x, y: spot.y }));
  stepTicks(state, 2);
  const id = Object.keys(state.buildings).find((k) => state.buildings[k]?.type === "warehouse");
  if (!id) throw new Error("warehouse missing");
  return id;
}

describe("storage capacity (Step031)", () => {
  it("counts operational warehouses only, gates on planks, and reaches the stats surface", () => {
    const state = freshState();
    const id = placeWarehouse(state);
    // Step167-bis: the base granary is a discovery reserve (2 400 food,
    // 1 600 water); one warehouse adds 600 / 400.
    expect(foodCapacity(state)).toBe(3000);
    expect(waterCapacity(state)).toBe(2000);
    expect(getColonyStats(state)).toMatchObject({ foodCapacity: 3000, waterCapacity: 2000 });

    mustOk(applyCommand(state, { kind: "setBuildingActive", id, active: false }));
    expect(foodCapacity(state)).toBe(2400);
    expect(waterCapacity(state)).toBe(1600);

    const building = freshState();
    stripToAnchor(building);
    building.resources.money = 1000;
    building.resources.planks = 10;
    const spot = freeCell(building);
    mustOk(applyCommand(building, { kind: "placeBuilding", type: "warehouse", x: spot.x, y: spot.y }));
    expect(foodCapacity(building)).toBe(2400); // under construction adds nothing

    const broke = freshState();
    stripToAnchor(broke);
    broke.resources.money = 1000;
    broke.resources.planks = 0;
    const other = freeCell(broke);
    expect(
      applyCommand(broke, { kind: "placeBuilding", type: "warehouse", x: other.x, y: other.y }).ok,
    ).toBe(false); // warehouse placement requires planks (industry gate)
  });

  it("discards overflow, clamps after consumption, and never exceeds capacity", () => {
    const overflow = freshState();
    stripToAnchor(overflow);
    overflow.resources.food = 2500;
    overflow.resources.water = 1700;
    expect(clampStorage(overflow)).toEqual({ foodWasted: 100, waterWasted: 100 });
    expect(overflow.resources).toMatchObject({ food: 2400, water: 1600 });

    const pinned = freshState();
    stripToAnchor(pinned);
    pinned.population = 0; // no consumption: pure production vs cap
    pinned.resources.food = 2400;
    pinned.resources.water = 1600;
    stepTicks(pinned, 1); // colony-center trickle +1, then clamp
    // Step101: conservation needs inhabitants, and this colony has none, so
    // the 2 401 units are clamped to the cap untouched: the granary pins at
    // 2 400. Water is unchanged (no degradation) and pins at 1 600 the same way.
    expect(pinned.resources).toMatchObject({ food: 2400, water: 1600 });

    const grown = freshState();
    stepTicks(grown, 50);
    expect(grown.resources.food).toBeLessThanOrEqual(foodCapacity(grown));
    expect(grown.resources.water).toBeLessThanOrEqual(waterCapacity(grown));
  });

});
