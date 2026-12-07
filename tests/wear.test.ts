import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { emptyTickFlows, stepTicks } from "@/domain/simulation/tick.js";
import { saveToString, parseSaveString } from "@/application/persistence/save.js";
import { buildingActivity } from "@/domain/building/activity.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getAlerts } from "@/application/queries/analysis.js";
import {
  TOOLS_PER_WORKSHOP_BATCH,
  WEAR_INTERVAL_TICKS,
  WEAR_START_AGE,
  ticksUntilToolBill,
  toolReserveTarget,
} from "@/domain/building/tools.js";
import { cellKey } from "@/domain/shared/cells.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";

/**
 * D7 wear (2026-11-21): every `WEAR_INTERVAL_TICKS` ticks the colony owes one
 * tool per staffed workplace, and the ones it cannot pay for rest that tick.
 * The bill is on the tick number, so there is no per-building counter to save
 * and the penalty is a lost tick, never a fraction of an integer yield.
 *
 * The bill starts in Age 3 (`WEAR_START_AGE`): the two ages below cannot carry
 * it (no wood and no free worker in Age 1, the growth ceiling in Age 2 — D7
 * §7), so the fixtures put the colony at that age and one test steps back.
 */

const CONFIG = {
  seed: "wear-test",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 12, y: 12, amount: 40 }],
  stoneDeposits: [],
};

/** One staffed workplace is enough to read the bill. */
function stateWithFarm(tools: number): { state: GameState; id: string } {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.wearEnabled = true;
  state.age = WEAR_START_AGE;
  state.resources.tools = tools;
  const road = { x: 4, y: 2 };
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 4, y: 3 }));
  state.population = 1;
  stepTicks(state, 2); // construction, then the assignment at the end of tick 2
  const id = Object.keys(state.buildings).find((key) => state.buildings[key]?.type === "farm");
  if (!id) throw new Error("missing farm");
  return { state, id };
}

/** A staffed farm (one bill) and a staffed workshop with wood to burn. */
function workshopColony(): GameState {
  const state = stockedState({ ...CONFIG, woodDeposits: [] });
  stripToAnchor(state);
  state.wearEnabled = true;
  state.age = WEAR_START_AGE;
  // Timber and water are sized for the WHOLE run to the bill (t20), not for the
  // build: since Step151 the farm and the workshop are paid in wood (−9), and
  // this fixture has neither a camp to refill it nor a well to drink from. Too
  // thin a stock and the posts fall unstaffed before the bill — the test would
  // then measure hunger and thirst instead of the wear law.
  state.resources.wood = 60;
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(4, 2)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 4, y: 3 }));
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(6, 2)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "workshop", x: 6, y: 3 }));
  state.population = 3;
  stepTicks(state, 2);
  // The stocked fixture ships 200 planks, i.e. at the store's ceiling: past it
  // the workshop cannot deliver and stops being staffed.
  state.resources.planks = 0;
  state.resources.water = 60;
  return state;
}

describe("the wear bill", () => {
  it("is charged on the interval and rests what it cannot pay", () => {
    const { state, id } = stateWithFarm(0);
    // Bring the colony to the tick before the bill, then cross it.
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick - 1);
    expect(state.restingWorkplaces[id]).toBeUndefined();

    stepTicks(state, 1);
    expect(state.tick).toBe(WEAR_INTERVAL_TICKS);
    expect(state.restingWorkplaces[id]).toBe(true);
    expect(buildingActivity(state, state.buildings[id]!)).toBe("no_tools");
  });

  it("pays one tool per staffed workplace and then lets it work", () => {
    const { state, id } = stateWithFarm(3);
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick);

    expect(state.tick).toBe(WEAR_INTERVAL_TICKS);
    expect(state.restingWorkplaces[id]).toBeUndefined();
    expect(state.resources.tools).toBe(2);
    expect(buildingActivity(state, state.buildings[id]!)).toBe("operational");
  });

  it("charges nothing below Age 3: the bill is an Age-3 cost", () => {
    const { state, id } = stateWithFarm(0);
    state.age = WEAR_START_AGE - 1;
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick);
    expect(state.tick).toBe(WEAR_INTERVAL_TICKS);
    expect(state.restingWorkplaces).toEqual({});
    expect(buildingActivity(state, state.buildings[id]!)).toBe("operational");
  });

  it("does not charge for a workplace nobody works in", () => {
    const { state } = stateWithFarm(0);
    state.population = 0;
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick);
    expect(state.restingWorkplaces).toEqual({});
    expect(state.resources.tools).toBe(0);
  });

  it("clears the rest on the next tick: the bill is not a permanent stop", () => {
    const { state, id } = stateWithFarm(0);
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick);
    expect(state.restingWorkplaces[id]).toBe(true);
    stepTicks(state, 1);
    expect(state.restingWorkplaces[id]).toBeUndefined();
  });
});

describe("the bill read before it lands", () => {
  it("counts down to the charge and restarts the clock on it", () => {
    const { state } = stateWithFarm(0);
    // The stock the workshops keep for the bill is also its size.
    expect(toolReserveTarget(state)).toBe(1);
    expect(ticksUntilToolBill(state)).toBe(WEAR_INTERVAL_TICKS - state.tick);

    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick);
    // Right after the charge, the next bill is a full interval away.
    expect(ticksUntilToolBill(state)).toBe(WEAR_INTERVAL_TICKS);
  });

  it("has no deadline and no size while the law is off", () => {
    const { state } = stateWithFarm(2);
    state.age = WEAR_START_AGE - 1;
    expect(ticksUntilToolBill(state)).toBeNull();
    expect(toolReserveTarget(state)).toBe(0);
  });

  it("names the gap the stock leaves on the next bill", () => {
    const { state } = stateWithFarm(0);
    expect(getColonyStats(state).toolBill).toBe(1);
    expect(getColonyStats(state).toolBillShort).toBe(1);
    // Covered: no workplace is short of its tool.
    state.resources.tools = TOOLS_PER_WORKSHOP_BATCH;
    expect(getColonyStats(state).toolBillShort).toBe(0);
  });

  // Step119: the player's four questions about the coming bill — zero stock,
  // below the bill, exactly the bill, above it — are answered by two numbers
  // (the size and the gap) and nothing else. The size follows the staffed
  // posts, the gap never goes negative.
  it("states the bill's size and the gap at every stock level (Step119)", () => {
    const state = workshopColony();
    const stats = () => getColonyStats(state);
    expect(stats().toolBill).toBe(2); // a staffed farm and a staffed workshop

    state.resources.tools = 0;
    expect(stats().toolBillShort).toBe(2);
    state.resources.tools = 1;
    expect(stats().toolBillShort).toBe(1);
    state.resources.tools = 2;
    expect(stats().toolBillShort).toBe(0);
    state.resources.tools = 5;
    expect(stats().toolBillShort).toBe(0);

    // One post loses its worker: the bill shrinks with the staffed set, and the
    // stock that was short a moment ago now covers it.
    state.resources.tools = 1;
    const farm = Object.values(state.buildings).find((b) => b.type === "farm");
    if (!farm) throw new Error("missing farm");
    farm.staffed = false;
    expect(stats().toolBill).toBe(1);
    expect(stats().toolBillShort).toBe(0);
  });

  // Step119: the panel and the alert say "N short — N rest for 1 tick". That
  // sentence is only true because the bill charges one tool per post in
  // canonical order, so the gap and the resting set are the same integer. Pinned
  // on the real tick, never on a re-derivation.
  it("rests exactly the posts the gap announced (Step119)", () => {
    const state = workshopColony();
    // Stop one tick short of the bill and only THEN empty the stock: the
    // workshops refill the reserve every tick they transform, so a zero set 18
    // ticks early is paid for before the bill lands.
    stepTicks(state, WEAR_INTERVAL_TICKS - state.tick - 1);
    state.resources.tools = 0;
    const announced = getColonyStats(state).toolBillShort;
    expect(announced).toBe(2);

    stepTicks(state, 1);

    expect(state.tick).toBe(WEAR_INTERVAL_TICKS);
    expect(Object.keys(state.restingWorkplaces)).toHaveLength(announced);
    expect(getColonyStats(state).toolBillShort).toBe(announced);
  });
});

describe("the alert before the bill", () => {
  /** The tool alert of a state, if it speaks at all. */
  function toolAlert(state: GameState): string | undefined {
    return getAlerts(state)
      .map((alert) => alert.message)
      .find((message) => message.startsWith("Outils :"));
  }

  it("stays silent while the bill is far and the panel already states the gap", () => {
    const state = workshopColony();
    // The gap is real and the panel states it all interval; the alert waits for
    // the last quarter, where a stalled stock is the bill's own failure.
    expect(getColonyStats(state).toolBillShort).toBeGreaterThan(0);
    expect(toolAlert(state)).toBeUndefined();
  });

  it("warns only inside the last quarter", () => {
    const state = workshopColony();
    state.resources.tools = 0;
    state.tick = WEAR_INTERVAL_TICKS - (WEAR_INTERVAL_TICKS / 4 + 1);
    expect(ticksUntilToolBill(state)).toBe(WEAR_INTERVAL_TICKS / 4 + 1);
    expect(toolAlert(state)).toBeUndefined();

    state.tick = WEAR_INTERVAL_TICKS - WEAR_INTERVAL_TICKS / 4;
    const away = ticksUntilToolBill(state) ?? 0;
    expect(away).toBe(WEAR_INTERVAL_TICKS / 4);
    expect(toolAlert(state)).toBe(
      `Outils : 2 manquants pour la facture dans ${away} ticks — 2 postes au repos pour 1 tick`,
    );
  });

  it("stays silent when the stock covers the bill on the last tick", () => {
    const state = workshopColony();
    state.tick = WEAR_INTERVAL_TICKS - 1;
    state.resources.tools = toolReserveTarget(state);
    expect(toolAlert(state)).toBeUndefined();
  });

  it("warns even with nothing that could make a tool", () => {
    // No workshop at all: the window is the only signal, and it still arrives.
    const { state } = stateWithFarm(0);
    state.tick = WEAR_INTERVAL_TICKS - 1;
    expect(toolAlert(state)).toBe(
      "Outils : 1 manquant pour la facture dans 1 ticks — 1 poste au repos pour 1 tick",
    );
  });

  it("says nothing while the law is off, even on the last tick", () => {
    const { state } = stateWithFarm(0);
    state.age = WEAR_START_AGE - 1;
    state.tick = WEAR_INTERVAL_TICKS - 1;
    expect(toolAlert(state)).toBeUndefined();
  });
});

describe("the tool reserve", () => {
  it("fills one bill's worth of tools before it makes planks, then stops", () => {
    const state = workshopColony();
    const toolsBefore = state.resources.tools;
    // Step096: the tick now reports the tool batch it really added. Before it,
    // every surface that wanted "tools per tick" had to re-derive the recipe
    // and could not see the reserve policy that decides it.
    const filling = emptyTickFlows();
    stepTicks(state, 1, filling);
    // One workshop batch yields TOOLS_PER_WORKSHOP_BATCH, capped by the reserve
    // it is filling: the bill is the number of staffed workplaces (farm + shop).
    expect(toolReserveTarget(state)).toBe(2);
    expect(state.resources.tools).toBe(toolsBefore + TOOLS_PER_WORKSHOP_BATCH);
    expect(filling.toolsProduced).toBe(TOOLS_PER_WORKSHOP_BATCH);

    const planksBefore = state.resources.planks;
    const funded = emptyTickFlows();
    stepTicks(state, 1, funded);
    expect(state.resources.planks).toBeGreaterThan(planksBefore);
    expect(state.resources.tools).toBe(TOOLS_PER_WORKSHOP_BATCH);
    // The reserve is full, so the same batch went to planks: the delta says so.
    expect(funded.toolsProduced).toBe(0);
    expect(funded.planksProduced).toBeGreaterThan(0);
  });

  it("reserves nothing while the wear law is off", () => {
    const state = workshopColony();
    state.wearEnabled = false;
    expect(toolReserveTarget(state)).toBe(0);
    const planksBefore = state.resources.planks;
    stepTicks(state, 1);
    expect(state.resources.planks).toBeGreaterThan(planksBefore);
    expect(state.resources.tools).toBe(0);
  });
});

describe("persistence", () => {
  it("keeps the tool stock and the wear flag across a save", () => {
    const { state } = stateWithFarm(7);
    const loaded = parseSaveString(saveToString(state));
    expect(loaded.resources.tools).toBe(7);
    expect(loaded.wearEnabled).toBe(true);
    // The rest set is derived: a reload must recompute, not inherit.
    expect(loaded.restingWorkplaces).toEqual({});
  });

  it("loads an older save with the shipped law (wear on)", () => {
    const { state } = stateWithFarm(3);
    const doc = JSON.parse(saveToString(state)) as { wearEnabled?: boolean };
    delete doc.wearEnabled;
    const loaded = parseSaveString(JSON.stringify(doc));
    expect(loaded.wearEnabled).toBe(true);
    expect(loaded.resources.tools).toBe(3);
  });
});
