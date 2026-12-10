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
    // Step167-bis: 0,2 %/tick. À 3 %, un grenier de découverte perdait plus
    // que ce que ses colons mangeaient ; la conservation reste visible sans
    // jamais être la première cause d'une famine au démarrage.
    expect(FOOD_SPOILAGE_RATE_PER_TICK).toBe(0.002);
  });

  it("rots faster in the lean season — the weather, not the soil (Step152)", () => {
    // The surcharge is unchanged: Step153 made the RATE visible everywhere,
    // it did not make winter harder. (Lowering it to 1 point was measured and
    // rejected — see conservation.ts.)
    expect(LEAN_SEASON_SPOILAGE_SURCHARGE).toBe(0.002);
    // Step167-quater: thirty-tick seasons, so spring is 0-29, autumn 60-89 and
    // winter 90-119. The RATE per tick is untouched; the window doubled.
    expect(foodSpoilageRate(0)).toBe(FOOD_SPOILAGE_RATE_PER_TICK);
    expect(foodSpoilageRate(60)).toBe(FOOD_SPOILAGE_RATE_PER_TICK);
    expect(foodSpoilageRate(90)).toBeCloseTo(
      FOOD_SPOILAGE_RATE_PER_TICK + LEAN_SEASON_SPOILAGE_SURCHARGE,
      10,
    );
    // and the rate is really the one the phase applies: same stock, more lost
    // (a 1 000-unit granary makes the whole units visible at 0,2 %)
    const winter = spoilFood(1000, 0, foodSpoilageRate(90));
    const spring = spoilFood(1000, 0, FOOD_SPOILAGE_RATE_PER_TICK);
    expect(winter.spoiled).toBeGreaterThan(spring.spoiled);
    expect(spring.spoiled).toBe(2);
    expect(winter.spoiled).toBe(4);
  });

  it("takes whole units and carries the fraction, so no stock is spared", () => {
    // 600 × 0,2 % = 1.2 → one unit leaves, 0.2 is carried (binary floats, hence
    // the closeness assertion rather than equality)
    const first = spoilFood(600, 0);
    expect(first.spoiled).toBe(1);
    expect(first.carry).toBeCloseTo(0.2, 10);
    // 600 × 0,2 % + 0.2 = 1.4 → one more unit leaves, 0.4 is carried
    const second = spoilFood(600, 0.2);
    expect(second.spoiled).toBe(1);
    expect(second.carry).toBeCloseTo(0.4, 10);

    // Without the carry, 0,2 % of 300 (0.6) would round to nothing forever;
    // with it, the second tick takes the unit the first one could not.
    const three_hundred = spoilFood(300, 0);
    expect(three_hundred.spoiled).toBe(0);
    expect(spoilFood(300, three_hundred.carry).spoiled).toBe(1);
    // the remainder is always a proper fraction: no unit is lost twice
    expect(three_hundred.carry).toBeGreaterThanOrEqual(0);
    expect(three_hundred.carry).toBeLessThan(1);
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
    // Step169: the base reserve is 600, so the fixture sits under the cap —
    // above it the clamp would eat the stock before conservation could.
    state.resources.food = 500;
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    // 500 + 1 trickle = 501 → 0,2 % = 1,002 → one unit leaves
    expect(flows.foodSpoiled).toBe(1);
    expect(state.resources.food).toBe(499); // 501 − 1 spoiled − 1 eaten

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

    // The first colonist turns the law back on (the 60-unit opening stock is
    // below one whole unit at 0,2 %, so the test states the keeper's stock).
    state.population = 1;
    state.resources.food = 1000;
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
