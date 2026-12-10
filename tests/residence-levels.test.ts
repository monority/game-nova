import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { housingCapacity } from "@/domain/population/population.js";
import { evaluateMilestones } from "@/domain/progression/progression.js";
import { freeCell, mustOk, stockedState, stripToAnchor } from "./helpers.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import {
  RESIDENCE_UPKEEP_INTERVAL_TICKS,
  RESIDENCE_UPKEEP_PLANKS_PER_HOUSE,
  RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  housingOf,
  payResidenceUpkeep,
  residenceLevelForAge,
  residenceUpkeepDue,
  writeResidenceLevels,
} from "@/domain/building/residence.js";
import { RESIDENCE_LEVELS } from "@/content/residence.js";
import { parseSave, serialize } from "@/application/persistence/save.js";
import { getColonyStats } from "@/application/queries/stats.js";

/**
 * The residence ladder (Step104, reworked Step167 P2). One test per promise of
 * the law that RUNS now: a house sleeps four, five then six colonists as the
 * age rises, the tick writes the rung and never takes it back, and the player
 * cannot buy one (the command is gone — `tsc` is the guard).
 *
 * The material bill of the top rung (Step112) is kept: it is still the price of
 * KEEPING a six-bed house, and it now applies to every house of an Age-3
 * colony, because every house reaches the top rung.
 *
 * The shipped D2 opening is the fixture, so capacities below are read as a
 * DELTA: the colony already sleeps its own colonists.
 */

const CONFIG = { seed: "residence-levels", width: 16, height: 16 };

function houseOfBuilding(state: GameState, id: string) {
  const house = state.buildings[id];
  if (!house) throw new Error(`no building ${id}`);
  return house;
}

/** A stocked colony with one finished house placed through the real command. */
function colonyWithHouse(age: number): { state: GameState; id: string } {
  const state = stockedState(CONFIG);
  state.age = age;
  const spot = freeCell(state);
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
  const id = Object.keys(state.buildings).find(
    (key) => state.buildings[key]?.type === "residence",
  );
  if (!id) throw new Error("the house was not placed");
  houseOfBuilding(state, id).status = "operational";
  houseOfBuilding(state, id).constructionTicksLeft = 0;
  return { state, id };
}

describe("residence levels (the beds follow the age)", () => {
  it("sleeps 4, 5 then 6 per house — one rung per age (owner decision D4)", () => {
    expect(RESIDENCE_LEVELS.map((level) => level.housing)).toEqual([4, 5, 6]);
    for (const level of RESIDENCE_LEVELS) {
      expect(level.level).toBeLessThanOrEqual(RESIDENCE_LEVELS.length);
    }
  });

  it("maps the age to the rung, and caps at the top of the ladder", () => {
    expect(residenceLevelForAge(1)).toBe(1);
    expect(residenceLevelForAge(2)).toBe(2);
    expect(residenceLevelForAge(3)).toBe(3);
    expect(residenceLevelForAge(4)).toBe(3);
  });

  it("is written by the tick: a house sleeps four the tick it is finished, before any age change", () => {
    const { state, id } = colonyWithHouse(1);
    // Placed at the first rung, which already sleeps four (Step167 P2).
    expect(houseOfBuilding(state, id).level).toBe(1);
    expect(housingOf(houseOfBuilding(state, id))).toBe(4);
    stepTicks(state, 1);
    expect(houseOfBuilding(state, id).level).toBe(1);
    expect(housingCapacity(state)).toBeGreaterThanOrEqual(4);
  });

  it("raises every house when the age rises, and never brings one back down", () => {
    const state = stockedState(CONFIG);
    const houses = Object.values(state.buildings).filter((b) => b.type === "residence");
    expect(houses.length).toBeGreaterThan(0);

    state.age = 2;
    stepTicks(state, 1);
    expect(houses.every((house) => house.level >= 2)).toBe(true);

    state.age = 3;
    stepTicks(state, 1);
    expect(houses.every((house) => house.level === 3)).toBe(true);

    // The law is a floor, not an assignment: a lower age does not undo a rung.
    state.age = 1;
    writeResidenceLevels(state);
    expect(houses.every((house) => house.level === 3)).toBe(true);
  });

  it("opens the Age-3 gate on BEDS, not on houses: four houses are twenty-four beds", () => {
    const state = stockedState(CONFIG);
    stripToAnchor(state);
    state.age = 3;
    const gate = () =>
      evaluateMilestones(state, 3).find((milestone) => milestone.id === "housing20");

    expect(gate()?.value).toBe(0);
    expect(gate()?.done).toBe(false);

    for (let i = 0; i < 3; i++) {
      const spot = freeCell(state);
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
    }
    // Six beds each at the top rung: eighteen slots, two short of the gate.
    for (const house of Object.values(state.buildings)) {
      if (house.type === "residence") {
        house.status = "operational";
        house.constructionTicksLeft = 0;
      }
    }
    stepTicks(state, 1);

    expect(gate()?.value).toBe(18);
    expect(gate()?.done).toBe(false);

    // The fourth house is the one that opens it: 24 beds, no extra rung bought.
    const spot = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
    for (const house of Object.values(state.buildings)) {
      if (house.type === "residence") {
        house.status = "operational";
        house.constructionTicksLeft = 0;
      }
    }
    stepTicks(state, 1);

    expect(gate()?.value).toBe(24);
    expect(gate()?.done).toBe(true);
  });

  // Step112 (owner decision 2026-11-26): the top rung has to cost something to
  // KEEP, in materials. The bill rides the global tick like the D7 tool bill, so
  // the promises are: nothing before the interval, planks plus a tool on it,
  // nothing for the rung below, no debt when the stores are empty — and the
  // tick really calls it (a law nobody calls is a comment).
  //
  // Planches depuis le 2026-12-10 (propriétaire) : la pierre est une maçonnerie
  // (puits, entrepôt, atelier), une grande maison se réagence en bois scié.
  it("charges the top rung's material bill every interval, and only to the top rung (Step112)", () => {
    const { state, id } = colonyWithHouse(3);
    const house = houseOfBuilding(state, id);
    house.level = 3; // set directly: the BILL is the subject, not a purchase
    state.resources.planks = 50;
    state.resources.tools = 10;
    const stoneBefore = state.resources.stone;

    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS - 1;
    expect(residenceUpkeepDue(state)).toEqual({ planks: 0, tools: 0 });
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.planks).toBe(50);
    expect(state.resources.tools).toBe(10);

    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS;
    expect(residenceUpkeepDue(state)).toEqual({
      planks: RESIDENCE_UPKEEP_PLANKS_PER_HOUSE,
      tools: RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
    });
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.planks).toBe(50 - RESIDENCE_UPKEEP_PLANKS_PER_HOUSE);
    expect(state.resources.tools).toBe(10 - RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);
    // Stone is not part of this bill any more: masonry pays for walls, not beds.
    expect(state.resources.stone).toBe(stoneBefore);

    // A house one rung down owes nothing: the bill prices the fittings.
    house.level = 2;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS * 2;
    const served = { planks: state.resources.planks, tools: state.resources.tools };
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.planks).toBe(served.planks);
    expect(state.resources.tools).toBe(served.tools);

    // Empty stores: partial payment, no debt, and the house is NOT degraded —
    // this law charges materials, it does not add a failure rule.
    house.level = 3;
    state.resources.tools = 0;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS * 3;
    expect(payResidenceUpkeep(state)).toBe(1);
    expect(state.resources.tools).toBe(0);
    expect(state.resources.planks).toBeGreaterThanOrEqual(0);
    expect(house.level).toBe(3);
  });

  // Step119: the player reads the coming workplace bill in the stats panel, and
  // the houses take tools on the very same tick. The size of that second bill is
  // published as its own number — never folded into the workplace bill, which is
  // paid in its own pass.
  it("publishes the houses' tool bill apart from the workplaces' (Step119)", () => {
    const { state, id } = colonyWithHouse(3);
    const house = houseOfBuilding(state, id);
    house.level = 3;
    state.tick = 7;
    // Not the tick of the bill: the row still states what the next one costs.
    expect(residenceUpkeepDue(state).tools).toBe(0);
    expect(getColonyStats(state).residenceToolBill).toBe(RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);

    house.level = 2;
    expect(getColonyStats(state).residenceToolBill).toBe(0);

    house.level = 3;
    house.active = false;
    expect(getColonyStats(state).residenceToolBill).toBe(0);
  });

  it("is charged by the tick itself, on the same clock as the tool bill (Step112)", () => {
    // A stripped colony: the anchor and one top-rung house, no workplace, so a
    // plank or a tool that moves can only be the residence bill.
    const state = stockedState(CONFIG);
    stripToAnchor(state);
    state.age = 3;
    const spot = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
    const house = Object.values(state.buildings).find((b) => b.type === "residence");
    if (!house) throw new Error("the house was not placed");
    house.status = "operational";
    house.constructionTicksLeft = 0;
    house.level = 3;
    state.resources.planks = 50;
    state.resources.tools = 10;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS - 1;

    stepTicks(state, 1);

    expect(state.tick).toBe(RESIDENCE_UPKEEP_INTERVAL_TICKS);
    expect(state.resources.planks).toBe(50 - RESIDENCE_UPKEEP_PLANKS_PER_HOUSE);
    expect(state.resources.tools).toBe(10 - RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);
  });

  it("keeps the level across a save, and loads a document without one as the first rung", () => {
    const { state, id } = colonyWithHouse(3);
    houseOfBuilding(state, id).level = 3;

    expect(houseOfBuilding(parseSave(serialize(state)), id).level).toBe(3);

    const older = serialize(state) as unknown as {
      buildings: Array<Record<string, unknown>>;
    };
    for (const building of older.buildings) delete building.level;
    const loaded = parseSave(JSON.parse(JSON.stringify(older)));
    expect(houseOfBuilding(loaded, id).level).toBe(1);
    expect(housingCapacity(loaded)).toBe(housingCapacity(state) - 2);
  });
});
