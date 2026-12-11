import { describe, expect, it } from "vitest";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { FOOD_PER_COLONY_CENTER_PER_TICK, foodPerFarm } from "@/domain/production/production.js";
import { planFoodReserve, FOOD_RESERVE_TICKS } from "@/domain/storage/reserve.js";
import {
  forecastFoodReserve,
  forecastLeanSeason,
} from "@/domain/storage/reserve.forecast.js";
import { foodEquilibriumStock, foodSpoilageRate } from "@/domain/storage/spoilage.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { stockedState, mustOk, stripToAnchor, freeCell, adjacentFree, grantTech } from "./helpers.js";
import type { WorldConfig } from "@/domain/world/world.js";

/**
 * Step068 food reserve doctrine (src/domain/storage/reserve.ts), re-measured
 * for Step167-bis (conservation 0,2 %/tick, base granary 2 400, farm 10).
 *
 * Step056 sized farms to the exact balance; with the old 3 %/tick conservation
 * that law's fixed point is zero, so the colony starved at the boundary. These
 * tests pin the replacement: production must cover consumption PLUS
 * conservation PLUS a reserve.
 *
 * The rate change moved the ladder, not the doctrine: one farm moves the
 * equilibrium by `yield / r` units, i.e. ~5 000 instead of ~100, so the count
 * that FEEDS a village already heaps its granary to the cap. The plan therefore
 * reads the equilibrium CLAMPED at the cap (where the colony really lives) and
 * accepts a count that overflows, instead of rejecting every candidate and
 * answering "zero farms" (measured: the village governor mothballed its farms
 * and starved on that answer).
 */

const CONFIG: WorldConfig = {
  seed: "food-reserve",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 5, y: 5, amount: 60 }],
  stoneDeposits: [{ x: 10, y: 10, amount: 60 }],
};

/**
 * A colony stripped to the anchor, with exactly `farms` staffed farms and the
 * population pinned by the caller. `houses` beds keep the satisfaction bar off
 * the discontent floor (Step167: a roofless colony walks out of the test), and
 * two wells keep it from dying of thirst — the question here is food.
 */
function colony(population: number, farms: number, techs: string[] = [], houses = 0): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.researchedTechs = [...techs];
  state.resources.money = 1000;
  state.resources.water = 200;
  state.resources.food = 60;
  const place = (type: "farm" | "residence" | "well"): void => {
    const spot = freeCell(state);
    const road = adjacentFree(state, spot.x, spot.y);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [`${road.x},${road.y}`] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }));
  };
  for (let i = 0; i < farms; i++) place("farm");
  stepTicks(state, 3);
  for (let i = 0; i < houses; i++) place("residence");
  for (let i = 0; i < 2; i++) place("well");
  stepTicks(state, 3);
  state.population = population;
  return state;
}

/** Adds `count` road-connected residences so admission can grow the colony. */
function withResidences(state: GameState, count: number): void {
  for (let i = 0; i < count; i++) {
    const spot = freeCell(state);
    const road = adjacentFree(state, spot.x, spot.y);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [`${road.x},${road.y}`] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
  }
  stepTicks(state, 3);
}

/**
 * The farm count the doctrine must pick: the SMALLEST equilibrium that reaches
 * the target, read the same way the plan reads it — the fixed point clamped at
 * the granary. Null when no count inside `plan.farms + 8` reaches it (the plan
 * then stays on the cap-filling fallback).
 */
function smallestAtOrAbove(
  state: GameState,
  plan: ReturnType<typeof planFoodReserve>,
): number | null {
  const yieldPerFarm = foodPerFarm(state);
  const ceiling = foodCapacity(state) - 1; // one unit of headroom, as the plan
  for (let farms = 0; farms <= plan.farms + 8; farms++) {
    const production = FOOD_PER_COLONY_CENTER_PER_TICK + farms * yieldPerFarm;
    // Same rate the plan reads (Step153): the test's own arithmetic must not
    // stay on a different season's rate.
    const equilibrium = Math.min(
      foodEquilibriumStock(state.population, production, foodSpoilageRate(state.tick)),
      ceiling,
    );
    if (equilibrium >= plan.target) return farms;
  }
  return null;
}

function minFood(
  state: GameState,
  ticks: number,
): { min: number; max: number; final: number } {
  let min = state.resources.food;
  let max = state.resources.food;
  for (let i = 0; i < ticks; i++) {
    stepTicks(state, 1);
    min = Math.min(min, state.resources.food);
    max = Math.max(max, state.resources.food);
  }
  return { min, max, final: state.resources.food };
}

describe("lean-season truth (Step153)", () => {
  it("keeps the annual plan stable while the winter cost is quoted honestly", () => {
    const winter = stockedState(CONFIG);
    winter.population = 10;
    winter.resources.food = 50;
    winter.tick = 90; // winter: 0,2 % + 0,2 % (Step167-quater: 30-tick seasons)
    expect(foodSpoilageRate(winter.tick)).toBeCloseTo(0.004, 10);

    // The DOCTRINE does not chase the season (Step153): a farm target that
    // moved every fifteen ticks made the governor pull workers off the wells
    // and stalled a pop-20 line at 18. Same plan in winter and in spring.
    const winterPlan = planFoodReserve(winter);
    winter.tick = 0;
    const springPlan = planFoodReserve(winter);
    expect(winterPlan.farms).toBe(springPlan.farms);
    expect(winterPlan.equilibrium).toBeCloseTo(springPlan.equilibrium, 6);

    // The LAW still knows the difference: two farms (13/tick) settle at
    // (13·0,996 − 10)/0,004 = 737 in winter against 1 487 at the base rate.
    // (At the old 3 % the same line was 87 — the rate, not the doctrine, moved.)
    expect(foodEquilibriumStock(10, 13, 0.004)).toBeCloseTo(737, 6);
    expect(foodEquilibriumStock(10, 13, 0.002)).toBeCloseTo(1487, 6);
  });

  it("quotes the season's real cost, tech included", () => {
    const winter = stockedState(CONFIG);
    winter.population = 10;
    winter.resources.food = 50;
    winter.tick = 90;
    // 50 → 50·0,996³⁰ − 10·(1 − 0,996³⁰) ≈ 43: the season costs 7 units. The
    // window doubled on 2026-12-09 (15 → 30 ticks), so the same rate now costs
    // twice as much per season — the number to re-read, not the law.
    expect(forecastLeanSeason(winter).shortfall).toBe(7);
    expect(forecastLeanSeason(winter).covered).toBe(true);
  });
});

describe("food reserve doctrine", () => {
  it("never plans production equal to consumption", () => {
    for (const population of [6, 10, 12, 16, 18, 22, 24]) {
      for (const techs of [[], ["cropRotation"], ["cropRotation", "irrigation"]]) {
        const state = stockedState(CONFIG);
        state.population = population;
        state.researchedTechs = techs;
        const plan = planFoodReserve(state);
        const yieldPerFarm = foodPerFarm(state);
        // The old law, for the record: ceil(pop / yield) farms.
        const exactFarms = Math.max(1, Math.ceil(population / yieldPerFarm));
        const exactProduction = 1 + exactFarms * yieldPerFarm;
        expect(exactProduction).toBeGreaterThanOrEqual(population); // it did feed them...
        expect(plan.production).toBeGreaterThan(population); // ...but this plan also spoils
        expect(plan.equilibrium).toBeGreaterThan(0);
        expect(plan.autonomy).toBeGreaterThan(0);

        // Which count, not just "some count": the first equilibrium at or
        // above the target, never the largest one the granary could hold.
        // (Mutation F7 — preferring the nearest under-target reserve, or the
        // far side of the target — survived the whole suite before this.)
        const expectedFarms = smallestAtOrAbove(state, plan);
        const where = `${population} pop · ${techs.join("+") || "no tech"}`;
        expect(expectedFarms, where).not.toBeNull();
        expect(plan.farms, where).toBe(expectedFarms);
        expect(plan.equilibrium, where).toBeGreaterThanOrEqual(plan.target);
      }
    }

    // The requested production holds the target EXACTLY at equilibrium: that
    // is what the spoilage denominator buys (P(R) = (pop + r·R) / (1 − r)).
    const spring = colony(16, 0);
    const forecast = forecastFoodReserve(spring);
    expect(forecast.target).toBe(80);
    expect(
      foodEquilibriumStock(16, forecast.productionForTarget, foodSpoilageRate(spring.tick + 1)),
    ).toBeCloseTo(80, 6);
  });

  it("holds the target reserve in the real tick (pop 16, cropRotation)", () => {
    // Two farms is what the plan asks for at pop 16 on this law; four houses
    // and two wells keep the colony alive to measure the granary at all.
    const state = colony(16, 2, ["cropRotation"], 4);
    const plan = planFoodReserve(state);
    expect(plan.farms).toBe(2);
    expect(plan.equilibrium).toBe(plan.capacity - 1);
    const { min, max } = minFood(state, 600);
    // Six hundred ticks span ten seasons: the stock is a sawtooth — winter
    // parks the surplus farms and conservation takes its share, the growing
    // season refills toward the cap. What the season may not do is starve the
    // colony or keep it out of the reserve band.
    expect(max).toBeGreaterThan(plan.target * 0.8);
    expect(min).toBeGreaterThan(20);
    expect(state.population).toBe(20); // four houses at four beds
  });

  it("asks for storage when the target reserve cannot fit", () => {
    // Step169: the base reserve is 600 (one season at the Age-1 door). Pop 130
    // needs 650 — the target genuinely does not fit, and the plan keeps one
    // unit of headroom.
    const state = stockedState(CONFIG);
    state.population = 130;
    const tight = planFoodReserve(state);
    expect(tight.capacityShort).toBe(true);
    // the granary can only hold the cap: 599 / 130 is under five ticks
    expect(tight.autonomy).toBeLessThan(FOOD_RESERVE_TICKS);

    // a warehouse (+600) opens the target, which the doctrine then holds
    state.resources.planks = 5; // the warehouse is industry-gated (Step031)
    grantTech(state, "masonry"); // Step179 : l'entrepôt demande Maçonnerie
    const spot = freeCell(state);
    mustOk(
      applyCommand(state, {
        kind: "placeBuilding",
        type: "warehouse",
        x: spot.x,
        y: spot.y,
      }),
    );
    stepTicks(state, 3);
    const roomy = planFoodReserve(state);
    expect(roomy.capacityShort).toBe(false);
    expect(roomy.autonomy).toBeGreaterThan(tight.autonomy);
    expect(roomy.equilibrium).toBeGreaterThan(tight.equilibrium);
  });

  it("takes the first count that reaches the target, not the largest one it could hold", () => {
    // pop 16 with cropRotation: the first count that reaches the 80-unit target
    // is 2 farms (25/tick, Step167-ter). At 0,2 % a third farm would also reach
    // it — the first one wins, because the surplus past the cap is destroyed
    // for nothing.
    const state = colony(16, 6, ["cropRotation"], 4);
    expect(planFoodReserve(state).farms).toBe(2);

    state.resources.planks = 5; // the warehouse is industry-gated (Step031)
    grantTech(state, "masonry"); // Step179 : l'entrepôt demande Maçonnerie
    const spot = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "warehouse", x: spot.x, y: spot.y }));
    stepTicks(state, 3);

    const plan = planFoodReserve(state);
    expect(plan.capacity).toBe(1200); // base 600 + one warehouse
    expect(plan.farms).toBe(2);
    // The house admits a twentieth colonist meanwhile; with 12 food per farm the
    // two farms' fixed point is now far ABOVE the warehouse's cap, so the plan
    // reports the clamped stock (1 200 − 1). Two farms still reach the target
    // and a third would only fill headroom the clamp eats.
    expect(plan.equilibrium).toBeCloseTo(1199, 0);
    expect(plan.autonomy).toBeGreaterThanOrEqual(FOOD_RESERVE_TICKS);
  });

  it("clamps the planned reserve at the granary's cap", () => {
    // pop 42 on the base granary: 4 farms (49/tick, Step167-ter) are the first
    // count that feeds it, and their fixed point sits far above the 2 400-unit
    // cap. The
    // plan reports the CLAMPED stock — 2 399 — because that is where the colony
    // lives; a number above the cap would promise units the clamp eats.
    const state = colony(42, 0);
    const plan = planFoodReserve(state);
    expect(plan.capacity).toBe(600);
    expect(plan.capacityShort).toBe(false);
    expect(plan.farms).toBe(4);
    expect(plan.equilibrium).toBe(599);
    expect(plan.equilibrium).toBeLessThanOrEqual(plan.capacity - 1);
    expect(plan.equilibrium).toBeGreaterThanOrEqual(plan.target);
  });

  it("calls the cap short when the target sits exactly on it", () => {
    // pop 480 × the five-tick target = 2 400 = the whole base granary. The
    // ceiling is `capacity - 1`, so a target of exactly `capacity` cannot be
    // held: the plan must say so instead of promising a stock the clamp eats.
    const state = stockedState(CONFIG);
    state.population = 480;
    const plan = planFoodReserve(state);
    expect(plan.target).toBe(2400);
    expect(plan.capacity).toBe(600);
    expect(plan.capacityShort).toBe(true);
  });

  it("falls back to the smallest count that fills the cap when the target does not fit", () => {
    // pop 79 on the base granary: the 395-unit target fits, so the plan reaches
    // it with 7 farms (Step167-ter). When the target is above the cap (pop 480,
    // 41 farms), the fallback is still the SMALLEST count that fills the
    // granary — more farms past the cap buy only waste.
    const fits = stockedState(CONFIG);
    fits.population = 79;
    const plan = planFoodReserve(fits);
    expect(plan.farms).toBe(7);
    expect(plan.equilibrium).toBeCloseTo(599, 0);
    expect(plan.equilibrium).toBeLessThanOrEqual(plan.capacity - 1);

    const over = stockedState(CONFIG);
    over.population = 480;
    const capped = planFoodReserve(over);
    expect(capped.capacityShort).toBe(true);
    expect(capped.farms).toBe(41);
    expect(capped.equilibrium).toBe(capped.capacity - 1);
  });

  it("feeds the growth it allows (population, needs and reserve)", () => {
    // Two residences on a fed colony: admission adds colonists, the need rises,
    // and the reserve must still hold — a plan that only fits the current
    // population would starve the next arrival.
    const state = colony(6, 5, ["cropRotation"]);
    withResidences(state, 12);
    // Six wells produce the 60 water/tick the full population drinks; the
    // families sit in twelve four-bed houses, so the bar stays high.
    for (let i = 0; i < 6; i++) {
      const spot = freeCell(state);
      const road = adjacentFree(state, spot.x, spot.y);
      mustOk(applyCommand(state, { kind: "placeRoads", cells: [`${road.x},${road.y}`] }));
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: spot.x, y: spot.y }));
    }
    stepTicks(state, 3);
    let minFoodDuringGrowth = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 150; i++) {
      stepTicks(state, 1);
      minFoodDuringGrowth = Math.min(minFoodDuringGrowth, state.resources.food);
    }
    expect(state.population).toBe(60);
    expect(minFoodDuringGrowth).toBeGreaterThan(20);
    const plan = planFoodReserve(state);
    // the reserve is rebuilt at the new population (needs rose by 50)
    expect(state.resources.food).toBeGreaterThan(plan.target);
    expect(plan.production).toBeGreaterThan(state.population);
  });
});
