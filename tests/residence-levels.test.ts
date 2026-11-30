import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { housingCapacity } from "@/domain/population/population.js";
import { evaluateMilestones } from "@/domain/progression/progression.js";
import { freeCell, mustOk, stockedState, stripToAnchor } from "./helpers.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import {
  RESIDENCE_UPKEEP_INTERVAL_TICKS,
  RESIDENCE_UPKEEP_STONE_PER_HOUSE,
  RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
  payResidenceUpkeep,
  residenceUpkeepDue,
} from "@/domain/building/residence.js";
import { parseSave, serialize } from "@/application/persistence/save.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { scoreGame } from "./selfplay.objectives.js";
import { upgradeCheapestResidence } from "./selfplay.governor.js";

/**
 * The residence ladder (Step104) — the colony's spine. One test per promise:
 * the stone step is what raises a house from one slot to two, the first age
 * cannot buy it, the tool step competes with the wear reserve, and the level
 * survives a save (a v23 document carries none, and loads as level 1).
 *
 * The fixture is the shipped D2 opening, so the capacities below are read as a
 * DELTA: the colony already houses nine colonists in its own houses, and the
 * question here is only what the new rung adds.
 */

const CONFIG = { seed: "residence-levels", width: 16, height: 16 };

function houseOf(state: GameState, id: string) {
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
  houseOf(state, id).status = "operational";
  houseOf(state, id).constructionTicksLeft = 0;
  return { state, id };
}

describe("residence levels (the stone-and-tools spine)", () => {
  it("buys the stone step and adds the slot the population phase admits against", () => {
    const { state, id } = colonyWithHouse(2);
    const before = { ...state.resources };
    const beforeCapacity = housingCapacity(state);

    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));

    expect(houseOf(state, id).level).toBe(2);
    expect(housingCapacity(state)).toBe(beforeCapacity + 1);
    // No planks: a slot bought with planks would lose to a new house (1 plank
    // for the same bed), so the rung is paid in its own tier's material.
    expect(state.resources.planks).toBe(before.planks);
    expect(state.resources.stone).toBe(before.stone - 4);
  });

  it("sells the stone step from the first age, and refuses the tool step before the third", () => {
    const opening = colonyWithHouse(1);
    mustOk(applyCommand(opening.state, { kind: "upgradeResidence", id: opening.id }));
    expect(houseOf(opening.state, opening.id).level).toBe(2);

    // Age 2 has no third rung: tools are Age-3 industry, and the refusal must
    // leave the house and the stores exactly as they were.
    const { state, id } = colonyWithHouse(2);
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));
    const before = { ...state.resources };

    const result = applyCommand(state, { kind: "upgradeResidence", id });

    expect(result).toEqual({ ok: false, reason: "ageTooLow" });
    expect(houseOf(state, id).level).toBe(2);
    expect(state.resources).toEqual(before);
  });

  it("refuses the tool step without tools, and takes them once the workshop has made them", () => {
    const { state, id } = colonyWithHouse(3);
    const beforeCapacity = housingCapacity(state);
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));
    state.resources.tools = 0;

    expect(applyCommand(state, { kind: "upgradeResidence", id })).toEqual({
      ok: false,
      reason: "insufficientTools",
    });
    expect(houseOf(state, id).level).toBe(2);

    state.resources.tools = 3;
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));

    expect(houseOf(state, id).level).toBe(3);
    expect(state.resources.tools).toBe(1);
    expect(housingCapacity(state)).toBe(beforeCapacity + 2);
  });

  it("counts slots, not houses, for the Age-3 gate", () => {
    const state = stockedState(CONFIG);
    const gate = () =>
      evaluateMilestones(state, 3).find((milestone) => milestone.id === "housing20");

    // the shipped opening: ten houses, ten beds — the old "20 residences" row
    // would have been just as false, and this one asks the same question
    expect(gate()?.value).toBe(10);
    expect(gate()?.done).toBe(false);

    for (const building of Object.values(state.buildings)) {
      if (building.type !== "residence") continue;
      building.level = 2;
    }

    // ten level-2 houses are twenty beds: upgrading must open the age as
    // surely as building ten more houses used to
    expect(gate()?.value).toBe(20);
    expect(gate()?.done).toBe(true);
  });

  // Step110 put the ladder at the centre of the bench's mark, so the row has to
  // be knowable from one house: a stone-step house counts nothing, a top-rung
  // house counts its three beds. The failure this pins is silent — a row that
  // always reads 0 would look exactly like "no posture climbs" (which the bench
  // also reports), and nothing else would catch it.
  it("counts only the last rung in the bench's mark (Step110)", () => {
    const { state, id } = colonyWithHouse(3);
    const topRung = () => scoreGame(state).rows.find((row) => row.id === "ladder")?.value ?? 0;

    expect(topRung()).toBe(0);
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));
    expect(topRung()).toBe(0);
    state.resources.tools = 3;
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));
    expect(topRung()).toBe(3);
  });

  // Step111: the two orders the bench can climb in. `depth` exists so the
  // question « is the top rung reachable when one house is hoisted at a time? »
  // is asked about a different policy than `prefer`; if the flag were ignored,
  // the bench would silently measure the same player twice and report « the
  // order changes nothing » (which is exactly what its first run said).
  it("hoists the tallest house under `depth`, the lowest by default (Step111)", () => {
    const fixture = (): GameState => {
      const state = stockedState(CONFIG);
      state.age = 3;
      state.resources.stone = 100;
      state.resources.tools = 6;
      const houses = Object.values(state.buildings).filter((b) => b.type === "residence");
      if (houses.length < 2) throw new Error("the opening carries fewer than two houses");
      // Every house on the stone step except one: unambiguously « lowest ».
      for (const house of houses) house.level = 2;
      const low = houses[0];
      if (!low) throw new Error("no house");
      low.level = 1;
      return state;
    };
    const levels = (state: GameState): number[] =>
      Object.values(state.buildings)
        .filter((b) => b.type === "residence")
        .map((b) => b.level)
        .sort((a, b) => a - b);

    const breadth = fixture();
    expect(upgradeCheapestResidence(breadth)).toBe(true);
    // Default: the bare house climbs to the stone step, nobody reaches the top.
    expect(new Set(levels(breadth))).toEqual(new Set([2]));

    const depth = fixture();
    expect(upgradeCheapestResidence(depth, true)).toBe(true);
    expect(levels(depth).filter((level) => level === 3)).toHaveLength(1);
    expect(levels(depth).filter((level) => level === 1)).toHaveLength(1);
  });

  // Step112 (owner decision 2026-11-26): the top rung has to cost something to
  // KEEP, in materials. The bill rides the global tick like the D7 tool bill, so
  // the promises are: nothing before the interval, stone plus a tool on it,
  // nothing for a stone-step house, no debt when the stores are empty — and the
  // tick really calls it (a law nobody calls is a comment).
  it("charges the top rung's material bill every interval, and only to the top rung (Step112)", () => {
    const { state, id } = colonyWithHouse(3);
    const house = houseOf(state, id);
    house.level = 3; // set directly: the BILL is the subject, not the purchase
    state.resources.stone = 50;
    state.resources.tools = 10;

    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS - 1;
    expect(residenceUpkeepDue(state)).toEqual({ stone: 0, tools: 0 });
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.stone).toBe(50);
    expect(state.resources.tools).toBe(10);

    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS;
    expect(residenceUpkeepDue(state)).toEqual({
      stone: RESIDENCE_UPKEEP_STONE_PER_HOUSE,
      tools: RESIDENCE_UPKEEP_TOOLS_PER_HOUSE,
    });
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.stone).toBe(50 - RESIDENCE_UPKEEP_STONE_PER_HOUSE);
    expect(state.resources.tools).toBe(10 - RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);

    // A stone-step house owes nothing: the bill prices the fittings.
    house.level = 2;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS * 2;
    const served = { stone: state.resources.stone, tools: state.resources.tools };
    expect(payResidenceUpkeep(state)).toBe(0);
    expect(state.resources.stone).toBe(served.stone);
    expect(state.resources.tools).toBe(served.tools);

    // Empty stores: partial payment, no debt, and the house is NOT degraded —
    // this law charges materials, it does not add a failure rule.
    house.level = 3;
    state.resources.tools = 0;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS * 3;
    expect(payResidenceUpkeep(state)).toBe(1);
    expect(state.resources.tools).toBe(0);
    expect(state.resources.stone).toBeGreaterThanOrEqual(0);
    expect(house.level).toBe(3);
  });

  // Step119: the player reads the coming workplace bill in the stats panel, and
  // the houses take tools on the very same tick. The size of that second bill is
  // published as its own number — never folded into the workplace bill, which is
  // paid in its own pass — and it is the size of the NEXT bill, not "due this
  // tick", so the row does not blink on and off every 20 ticks.
  it("publishes the houses' tool bill apart from the workplaces' (Step119)", () => {
    const { state, id } = colonyWithHouse(3);
    const house = houseOf(state, id);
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
    // stone or a tool that moves can only be the residence bill.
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
    state.resources.stone = 50;
    state.resources.tools = 10;
    state.tick = RESIDENCE_UPKEEP_INTERVAL_TICKS - 1;

    stepTicks(state, 1);

    expect(state.tick).toBe(RESIDENCE_UPKEEP_INTERVAL_TICKS);
    expect(state.resources.stone).toBe(50 - RESIDENCE_UPKEEP_STONE_PER_HOUSE);
    expect(state.resources.tools).toBe(10 - RESIDENCE_UPKEEP_TOOLS_PER_HOUSE);
  });

  it("keeps the level across a save, and loads a document without one as level 1", () => {
    const { state, id } = colonyWithHouse(2);
    mustOk(applyCommand(state, { kind: "upgradeResidence", id }));

    expect(houseOf(parseSave(serialize(state)), id).level).toBe(2);

    const older = serialize(state) as unknown as {
      buildings: Array<Record<string, unknown>>;
    };
    for (const building of older.buildings) delete building.level;
    const loaded = parseSave(JSON.parse(JSON.stringify(older)));
    expect(houseOf(loaded, id).level).toBe(1);
    expect(housingCapacity(loaded)).toBe(housingCapacity(state) - 1);
  });
});
