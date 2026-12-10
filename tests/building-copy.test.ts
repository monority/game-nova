import { describe, expect, it } from "vitest";
import { BUILDING_DETAIL } from "@/app/ui/copy/buildings.js";
import { RESIDENCE_LEVELS } from "@/content/residence.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  FOOD_PER_FARM_PER_TICK,
  WATER_PER_SERVED_COLONIST_PER_TICK,
  WATER_PER_WELL_PER_TICK,
} from "@/domain/production/production.js";
import { FOOD_PER_GATHERING_HUT_PER_TICK } from "@/domain/production/gathering.js";
import {
  STONE_PER_QUARRY_PER_TICK,
  WOOD_PER_COLONY_CENTER_PER_TICK,
  WOOD_PER_LUMBER_CAMP_PER_TICK,
} from "@/domain/production/extraction.js";
import {
  PLANKS_PER_WORKSHOP_PER_TICK,
  WOOD_PER_PLANK_BATCH,
} from "@/domain/production/transformation.js";
import { COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK } from "@/domain/economy/economy.js";
import { pollutionContributionPerTick } from "@/domain/environment/environment.js";
import { WOOD_REGROWTH_PER_PARK_PER_TICK } from "@/domain/resource/forest.js";
import {
  BASE_FOOD_CAPACITY,
  BASE_WATER_CAPACITY,
  FOOD_PER_WAREHOUSE,
  WATER_PER_WAREHOUSE,
} from "@/domain/storage/storage.js";

/**
 * The inspection lines must say the numbers the simulation APPLIES (Step172).
 *
 * Step170 had already fixed one line by hand (the warehouse still said
 * "base 2 400 / 1 600" two lots after the caps became 600 / 600). The other
 * eleven carried numbers copied from the law, and a copy cannot follow a
 * rebalance. The texts now read their sources; this guard compares each figure
 * it shows with the figure the law holds, so a hard-coded value that drifts
 * fails here instead of lying to the player.
 */
describe("the building copy reads the law, it does not copy it", () => {
  it("says the beds of every rung, from the ladder itself", () => {
    for (const { housing } of RESIDENCE_LEVELS) {
      expect(BUILDING_DETAIL.residence).toContain(`${String(housing)} lits`);
    }
    expect(BUILDING_DETAIL.residence).toContain(String(FOOD_PER_COLONIST_PER_TICK));
    expect(BUILDING_DETAIL.residence).toContain(
      String(WATER_PER_SERVED_COLONIST_PER_TICK),
    );
  });

  it("says the food and water yields read by the tick", () => {
    expect(BUILDING_DETAIL.gatheringHut).toContain(
      String(FOOD_PER_GATHERING_HUT_PER_TICK),
    );
    expect(BUILDING_DETAIL.farm).toContain(String(FOOD_PER_FARM_PER_TICK));
    expect(BUILDING_DETAIL.well).toContain(String(WATER_PER_WELL_PER_TICK));
  });

  it("says the wood, stone and centre yields read by the tick", () => {
    expect(BUILDING_DETAIL.lumberCamp).toContain(
      String(WOOD_PER_LUMBER_CAMP_PER_TICK),
    );
    expect(BUILDING_DETAIL.quarry).toContain(String(STONE_PER_QUARRY_PER_TICK));
    expect(BUILDING_DETAIL.colonyCenter).toContain(
      String(WOOD_PER_COLONY_CENTER_PER_TICK),
    );
  });

  it("says the workshop's commerce, batch, planks and emission", () => {
    expect(BUILDING_DETAIL.workshop).toContain(
      String(COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK),
    );
    expect(BUILDING_DETAIL.workshop).toContain(String(WOOD_PER_PLANK_BATCH));
    expect(BUILDING_DETAIL.workshop).toContain(
      String(PLANKS_PER_WORKSHOP_PER_TICK),
    );
    expect(BUILDING_DETAIL.workshop).toContain(
      String(pollutionContributionPerTick("workshop")),
    );
  });

  it("says the park's absorption and regrowth, and the warehouses' storage", () => {
    expect(BUILDING_DETAIL.park).toContain(
      String(-pollutionContributionPerTick("park")),
    );
    expect(BUILDING_DETAIL.park).toContain(
      String(WOOD_REGROWTH_PER_PARK_PER_TICK),
    );
    expect(BUILDING_DETAIL.warehouse).toContain(String(FOOD_PER_WAREHOUSE));
    expect(BUILDING_DETAIL.warehouse).toContain(String(WATER_PER_WAREHOUSE));
    expect(BUILDING_DETAIL.warehouse).toContain(String(BASE_FOOD_CAPACITY));
    expect(BUILDING_DETAIL.warehouse).toContain(String(BASE_WATER_CAPACITY));
  });
});
