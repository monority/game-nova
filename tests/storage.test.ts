import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { clampStorage, foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { freeCell, grantTech, mustOk, stripToAnchor , stockedState} from "./helpers.js";

const CONFIG = { seed: "storage-test", width: 16, height: 16 };

function freshState(): GameState {
  return stockedState(CONFIG);
}

/** Funded isolated colony, then an operational warehouse (2-tick build). */
function placeWarehouse(state: GameState): string {
  stripToAnchor(state);
  grantTech(state, "masonry"); // Step179 : l'entrepôt demande Maçonnerie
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
    // Step169: the base reserve is ONE SEASON at the Age-1 door (20 mouths x
    // 30 ticks = 600), food and water alike; one warehouse adds 600 / 400.
    expect(foodCapacity(state)).toBe(1200);
    expect(waterCapacity(state)).toBe(1000);
    expect(getColonyStats(state)).toMatchObject({ foodCapacity: 1200, waterCapacity: 1000 });

    mustOk(applyCommand(state, { kind: "setBuildingActive", id, active: false }));
    expect(foodCapacity(state)).toBe(600);
    expect(waterCapacity(state)).toBe(600);

    const building = freshState();
    stripToAnchor(building);
    grantTech(building, "masonry"); // Step179 : l'entrepôt demande Maçonnerie
    building.resources.money = 1000;
    building.resources.planks = 10;
    const spot = freeCell(building);
    mustOk(applyCommand(building, { kind: "placeBuilding", type: "warehouse", x: spot.x, y: spot.y }));
    expect(foodCapacity(building)).toBe(600); // under construction adds nothing

    const broke = freshState();
    stripToAnchor(broke);
    grantTech(broke, "masonry"); // la porte mesurée ici est celle des planches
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
    overflow.resources.food = 700;
    overflow.resources.water = 700;
    expect(clampStorage(overflow)).toEqual({ foodWasted: 100, waterWasted: 100 });
    expect(overflow.resources).toMatchObject({ food: 600, water: 600 });

    const pinned = freshState();
    stripToAnchor(pinned);
    pinned.population = 0; // no consumption: pure production vs cap
    pinned.resources.food = 600;
    pinned.resources.water = 600;
    stepTicks(pinned, 1); // colony-center trickle +1, then clamp
    // Step101: conservation needs inhabitants, and this colony has none, so
    // the 601 units are clamped to the cap untouched: the granary pins at
    // 600. Water is unchanged (no degradation) and pins at 600 the same way.
    expect(pinned.resources).toMatchObject({ food: 600, water: 600 });

    const grown = freshState();
    stepTicks(grown, 50);
    expect(grown.resources.food).toBeLessThanOrEqual(foodCapacity(grown));
    expect(grown.resources.water).toBeLessThanOrEqual(waterCapacity(grown));
  });

});
