import { describe, expect, it } from "vitest";
import { applyCommand } from "@/domain/simulation/commands.js";
import type { GameState } from "@/domain/simulation/state.js";
import { createInitialState } from "@/domain/simulation/state.js";
import { stepSimulation } from "@/domain/simulation/tick.js";
import {
  DISCONTENT_DEPARTURE_TICKS,
  satisfactionPalier,
  satisfactionPercent,
  ticksUntilDiscontentDeparture,
  updateSatisfaction,
  type SatisfactionPalier,
} from "@/domain/population/satisfaction.js";
import { parseSaveString, saveToString } from "@/application/persistence/save.js";
import { freeCell, mustOk, stockedState, stripToAnchor } from "./helpers.js";

/**
 * The satisfaction law (Step167 P3), measured without a browser and without the
 * tick where the law itself is the subject: the percentage is a pure function,
 * the departure is a counter, and both are pinned at their boundaries.
 *
 * The owner's two sentences are the two halves of this file: "la maison fait
 * l'habitant" (the roof is a need from the first age — five colonists and no
 * house is 0 %) and "si la satisfaction est trop basse POUR UN MOMENT, il s'en
 * va" (sixty ticks under 50 %, never on the fifty-ninth).
 */

const CONFIG = { seed: "satisfaction-test", width: 16, height: 16 };

/** A colony with enough houses and nothing else: the roof is the only variable. */
function settlement(houses: number, parks = 0): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.age = 1;
  // The stocked fixture ships a full D2 colony; the population is set by each
  // case, so the two ticks that finish the houses cannot starve anyone.
  state.population = 0;
  for (let i = 0; i < houses + parks; i++) {
    const spot = freeCell(state);
    const type = i < houses ? "residence" : "park";
    mustOk(applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }));
  }
  stepSimulation(state);
  stepSimulation(state);
  return state;
}

function village(): GameState {
  return createInitialState(CONFIG, { opening: "village" });
}

function palierOf(percent: number): SatisfactionPalier {
  return satisfactionPalier(percent);
}

describe("satisfaction — the percentage", () => {
  it("is 100 % when nobody lives there: no mouth to dissatisfy", () => {
    const state = settlement(0);
    expect(state.population).toBe(0);
    expect(satisfactionPercent(state, 0, 0)).toBe(100);
  });

  it("counts a colonist who ate, drank and has a bed as satisfied", () => {
    const state = settlement(1);
    state.population = 1;
    expect(satisfactionPercent(state, 1, 1)).toBe(100);
  });

  it("does not count a colonist the wells could not serve", () => {
    const state = settlement(2);
    state.population = 2;
    expect(satisfactionPercent(state, 2, 1)).toBe(50);
    expect(satisfactionPercent(state, 2, 0)).toBe(0);
  });

  it("does not count a colonist the granary could not feed", () => {
    const state = settlement(2);
    state.population = 2;
    expect(satisfactionPercent(state, 1, 2)).toBe(50);
    expect(satisfactionPercent(state, 0, 2)).toBe(0);
  });

  it("makes the roof a need from the first age: five colonists, no house, 0 %", () => {
    const state = village();
    expect(state.population).toBe(5);
    expect(state.age).toBe(1);
    // Fed and watered by the starting kit, and still 0 %: nobody has a roof.
    // This is the owner's rule ("il peut rester, mais…"), not a penalty to hide.
    expect(satisfactionPercent(state, 5, 5)).toBe(0);
  });

  it("rises with the houses: one house sleeps four out of five mouths, 80 %", () => {
    // Step167 P2: a house gives FOUR beds, so one house covers four colonists
    // and the fifth is the one without a roof.
    const state = settlement(1);
    state.population = 5;
    expect(satisfactionPercent(state, 5, 5)).toBe(80);
  });

  it("reads the air from the second age only", () => {
    const state = settlement(2);
    state.population = 2;
    state.pollution = 80; // quality 20, under the admission gate (25)
    state.age = 1;
    expect(satisfactionPercent(state, 2, 2)).toBe(100);
    state.age = 2;
    expect(satisfactionPercent(state, 2, 2)).toBe(0);
  });

  it("reads comfort from the third age: one active park per ten inhabitants", () => {
    const state = settlement(12, 1);
    state.population = 12;
    state.age = 2;
    expect(satisfactionPercent(state, 12, 12)).toBe(100);
    state.age = 3;
    // One park covers ten of the twelve: the two surplus mouths are not
    // comfortable, and the bar says so before the player counts the lawns.
    expect(satisfactionPercent(state, 12, 12)).toBe(83);
  });
});

describe("satisfaction — the bands", () => {
  it("names the four bands at their boundaries", () => {
    const cases: Array<[number, SatisfactionPalier]> = [
      [0, "precaire"],
      [49, "precaire"],
      [50, "fragile"],
      [69, "fragile"],
      [70, "correct"],
      [84, "correct"],
      [85, "prospere"],
      [100, "prospere"],
    ];
    for (const [percent, palier] of cases) expect(palierOf(percent)).toBe(palier);
  });
});

describe("satisfaction — the departure", () => {
  it("leaves on the sixtieth tick under the threshold, never the fifty-ninth", () => {
    const state = village();
    for (let tick = 1; tick < DISCONTENT_DEPARTURE_TICKS; tick++) {
      expect(updateSatisfaction(state, 5, 5)).toBe(0);
      expect(state.population).toBe(5);
      expect(ticksUntilDiscontentDeparture(state)).toBe(DISCONTENT_DEPARTURE_TICKS - tick);
    }
    expect(updateSatisfaction(state, 5, 5)).toBe(1);
    expect(state.population).toBe(4);
    // The counter restarts: the colonist who left answered this crisis.
    expect(state.mecontentementTicks).toBe(0);
  });

  it("forgets an interrupted crisis: one happy tick resets the count", () => {
    const state = village();
    for (let tick = 0; tick < 30; tick++) updateSatisfaction(state, 5, 5);
    expect(state.mecontentementTicks).toBe(30);
    state.population = 0; // nobody left to dissatisfy: the bar is 100 %
    updateSatisfaction(state, 0, 0);
    expect(state.mecontentementTicks).toBe(0);
    expect(ticksUntilDiscontentDeparture(state)).toBeNull();
  });

  it("holds the band's own clock: satisfactionPalierTicks counts, and restarts when the band changes", () => {
    const state = settlement(2);
    state.population = 2; // one satisfied mouth out of two: 50 %, fragile
    for (let tick = 0; tick < 3; tick++) updateSatisfaction(state, 1, 1);
    expect(state.satisfaction).toBe(50);
    expect(state.satisfactionPalierTicks).toBe(3);
    updateSatisfaction(state, 2, 2); // 100 %, prospère: a new band
    expect(state.satisfactionPalierTicks).toBe(1);
    updateSatisfaction(state, 2, 2);
    expect(state.satisfactionPalierTicks).toBe(2);
  });
});

describe("satisfaction — the tick and the save", () => {
  it("the tick fills the bar the same tick a house finishes", () => {
    const state = village();
    const spot = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }));
    stepSimulation(state);
    expect(state.satisfaction).toBe(0);

    const homes = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: homes.x, y: homes.y }));
    stepSimulation(state);
    stepSimulation(state);
    // Four beds for five colonists: 80 %, correct — the fifth mouth is the one
    // without a roof, and the bar says so without announcing a departure.
    // Three ticks have run (the first, with no house, already counted).
    expect(state.satisfaction).toBe(80);
    expect(state.mecontentementTicks).toBe(0);
    expect(ticksUntilDiscontentDeparture(state)).toBeNull();
  });

  it("round-trips the three fields exactly", () => {
    const state = settlement(2);
    state.population = 2;
    state.satisfaction = 42;
    state.satisfactionPalierTicks = 7;
    state.mecontentementTicks = 12;
    const loaded = parseSaveString(saveToString(state));
    expect(loaded.satisfaction).toBe(42);
    expect(loaded.satisfactionPalierTicks).toBe(7);
    expect(loaded.mecontentementTicks).toBe(12);
  });

  it("reads a save written before the bar as content, never as a pending departure", () => {
    const state = settlement(2);
    state.population = 2;
    const document = JSON.parse(saveToString(state)) as Record<string, unknown>;
    delete document.satisfaction;
    delete document.satisfactionPalierTicks;
    delete document.mecontentementTicks;
    const loaded = parseSaveString(JSON.stringify(document));
    expect(loaded.satisfaction).toBe(100);
    expect(loaded.satisfactionPalierTicks).toBe(0);
    expect(loaded.mecontentementTicks).toBe(0);
  });
});
