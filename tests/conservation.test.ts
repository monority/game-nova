import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { emptyTickFlows, stepSimulation, stepTicks } from "@/domain/simulation/tick.js";
import {
  SaveValidationError,
  parseSave,
  parseSaveString,
  saveToString,
  serialize,
} from "@/application/persistence/save.js";
import {
  FOOD_SPOILAGE_RATE_PER_TICK,
  LEAN_SEASON_SPOILAGE_SURCHARGE,
} from "@/content/conservation.js";
import {
  foodSpoilageRate,
  foodTicksRemaining,
  projectFoodTick,
  spoilFood,
} from "@/domain/storage/spoilage.js";
import { stripToAnchor } from "./helpers.js";

/**
 * Food conservation (Step067) — docs/roadmap/Step056-food-preservation-design.md.
 *
 * Locked here: the proportional law, the carried fraction, the phase order
 * (after production, before consumption), the absence of water degradation,
 * the save v19 migration and bit-identical determinism.
 */

const CONFIG = { seed: "conservation-test", width: 16, height: 16 };

function freshState(): GameState {
  return createInitialState(CONFIG);
}

/** Only the Colony Center: one food/tick of trickle, no consumers. */
function anchoredState(): GameState {
  const state = freshState();
  stripToAnchor(state);
  state.population = 0;
  return state;
}

describe("conservation law (Step067)", () => {
  it("is the approved experimental rate, owned by content", () => {
    expect(FOOD_SPOILAGE_RATE_PER_TICK).toBe(0.03);
  });

  it("rots faster in the lean season — the weather, not the soil (Step152)", () => {
    // The surcharge is unchanged: Step153 made the RATE visible everywhere,
    // it did not make winter harder. (Lowering it to 1 point was measured and
    // rejected — see conservation.ts.)
    expect(LEAN_SEASON_SPOILAGE_SURCHARGE).toBe(0.02);
    // spring (0-14) and autumn (30-44) keep the base rate; winter (45-59) adds
    expect(foodSpoilageRate(0)).toBe(FOOD_SPOILAGE_RATE_PER_TICK);
    expect(foodSpoilageRate(30)).toBe(FOOD_SPOILAGE_RATE_PER_TICK);
    expect(foodSpoilageRate(45)).toBeCloseTo(FOOD_SPOILAGE_RATE_PER_TICK + 0.02, 10);
    // and the rate is really the one the phase applies: same stock, more lost
    const winter = spoilFood(100, 0, foodSpoilageRate(45));
    const spring = spoilFood(100, 0, FOOD_SPOILAGE_RATE_PER_TICK);
    expect(winter.spoiled).toBeGreaterThan(spring.spoiled);
    expect(spring.spoiled).toBe(3);
    expect(winter.spoiled).toBe(5);
  });

  it("takes whole units and carries the fraction, so no stock is spared", () => {
    // 60 × 3% = 1.8 → one unit leaves, 0.8 is carried (binary floats, hence
    // the closeness assertion rather than equality)
    const first = spoilFood(60, 0);
    expect(first.spoiled).toBe(1);
    expect(first.carry).toBeCloseTo(0.8, 10);
    // 60 × 3% + 0.8 = 2.6 → two units leave, 0.6 is carried
    const second = spoilFood(60, 0.8);
    expect(second.spoiled).toBe(2);
    expect(second.carry).toBeCloseTo(0.6, 10);

    // Without the carry, 3% of 30 (0.9) would round to nothing forever; with
    // it, the second tick takes the unit the first one could not.
    const thirty = spoilFood(30, 0);
    expect(thirty.spoiled).toBe(0);
    expect(spoilFood(30, thirty.carry).spoiled).toBe(1);
    // the remainder is always a proper fraction: no unit is lost twice
    expect(thirty.carry).toBeGreaterThanOrEqual(0);
    expect(thirty.carry).toBeLessThan(1);
  });

  it("spoils the produced stock, never the pre-production one", () => {
    // 33 food + 1 trickle = 34 → 3% of 34 = 1.02 → one unit leaves.
    // The pre-production variant (3% of 33 = 0.99) would leave the stock at 34.
    // (spoil-before-consume needs an eater to be observable: pinned by the
    // real-tick agreement in `cockpit-forecast` and `food-reserve`.)
    // One colonist (Step101: conservation needs a keeper) eats the trickle, so
    // the loss is the only thing that moves the stock down.
    const state = anchoredState();
    state.population = 1;
    state.resources.food = 33;
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    expect(flows.foodSpoiled).toBe(1);
    expect(state.resources.food).toBe(32); // 34 − 1 spoiled − 1 eaten

    // the law spends food only: with nobody drinking, a colony with no wells
    // keeps its water for 50 ticks
    state.population = 0;
    state.resources.water = 40;
    stepTicks(state, 50);
    expect(state.resources.water).toBe(40);
  });

  it("leaves an empty colony's granary alone (Step101)", () => {
    // The empty opening itself: 60 food, no inhabitants. Nobody is keeping the
    // granary, so nothing is lost until the first colonist moves in — the
    // player used to meet a drain before meeting a colonist.
    const state = createInitialState(CONFIG, { opening: "empty" });
    expect(state.population).toBe(0);
    expect(state.foodSpoilCarry).toBe(0);
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    expect(flows.foodSpoiled).toBe(0);
    expect(state.foodSpoilCarry).toBe(0); // the fraction is not deferred either

    // The projection agrees with the phase it predicts (no drift), and no
    // countdown is promised to a colony with no appetite.
    const projection = projectFoodTick(state);
    expect(projection.spoiled).toBe(0);
    expect(foodTicksRemaining(state)).toBeNull();

    // The first colonist turns the law back on.
    state.population = 1;
    stepSimulation(state, flows);
    expect(flows.foodSpoiled).toBeGreaterThan(0);
  });

  it("keeps the food ledger closed every tick", () => {
    const state = freshState();
    const flows = emptyTickFlows();
    let stock = state.resources.food;
    for (let i = 0; i < 300; i++) {
      stepSimulation(state, flows);
      expect(state.resources.food).toBe(
        stock + flows.foodProduced - flows.foodConsumed - flows.foodSpoiled - flows.foodWasted,
      );
      expect(state.resources.food).toBeGreaterThanOrEqual(0);
      stock = state.resources.food;
    }
  });

});

describe("conservation persistence (save v19)", () => {
  it("round-trips a non-zero carried fraction and keeps the trajectory", () => {
    const state = freshState();
    stepTicks(state, 7);
    expect(state.foodSpoilCarry).toBeGreaterThan(0);
    const restored = parseSave(serialize(state));
    expect(restored).toEqual(state);
    expect(parseSaveString(saveToString(state))).toEqual(state);

    // a saved/loaded colony evolves exactly like the one that never reloaded
    const control = parseSave(serialize(state));
    stepTicks(state, 50);
    stepTicks(control, 50);
    expect(control).toEqual(state);
  });

  it("migrates v18 without touching the stocks and starts the carry at 0", () => {
    const state = freshState();
    stepTicks(state, 12);
    const document: Record<string, unknown> = { ...serialize(state) };
    delete document.foodSpoilCarry;
    document.formatVersion = 18;
    const migrated = parseSave(document);
    expect(migrated.resources).toEqual(state.resources); // no food destroyed
    expect(migrated.foodSpoilCarry).toBe(0);
    expect(migrated.resources.food).toBe(state.resources.food);
  });

  it("rejects a carried fraction that is not a proper fraction", () => {
    const document: Record<string, unknown> = { ...serialize(freshState()) };
    expect(() => parseSave({ ...document, foodSpoilCarry: 1 })).toThrow(SaveValidationError);
    expect(() => parseSave({ ...document, foodSpoilCarry: -0.1 })).toThrow(SaveValidationError);
    expect(() => parseSave({ ...document, foodSpoilCarry: undefined })).toThrow(SaveValidationError);
  });
});
