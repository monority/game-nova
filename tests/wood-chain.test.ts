import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { emptyTickFlows, stepTicks } from "@/domain/simulation/tick.js";
import type { GameState } from "@/domain/simulation/state.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";
import {
  emptyWoodChain,
  sampleWoodChain,
  summarizeWoodChain,
} from "./selfplay.woodchain.js";

/**
 * Step124 — the diagnostic module is harness code, but its counters decide a
 * report: each one is pinned on a state whose answer is known by hand.
 *
 * A camp becomes operational during tick 2 and is staffed at the END of tick 2,
 * so the first tick it really cuts is tick 3 (same timing the extraction tests
 * document).
 */

const CONFIG = {
  seed: "wood-chain-test",
  width: 20,
  height: 20,
  woodDeposits: [{ x: 3, y: 3, amount: 10 }],
  stoneDeposits: [{ x: 10, y: 10, amount: 8 }],
};

function isolated(): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.population = 0;
  return state;
}

function place(state: GameState, type: "lumberCamp" | "workshop", x: number, y: number): string {
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(x + 1, y)] }));
  const result = applyCommand(state, { kind: "placeBuilding", type, x, y });
  mustOk(result);
  return Object.keys(state.buildings).find((id) => {
    const b = state.buildings[id];
    return b?.type === type && b.x === x && b.y === y;
  })!;
}

describe("Step124 wood-chain counters", () => {
  it("attributes a camp's cut to that camp and agrees with the tick flow", () => {
    const state = isolated();
    place(state, "lumberCamp", 4, 3); // adjacent to (3,3)
    state.population = 1;
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    const tick = (): void => {
      stepTicks(state, 1, flows);
      sampleWoodChain(chain, state, flows);
    };
    tick(); // t1: under construction, seen
    tick(); // t2: operational, staffed at the end of the tick
    tick(); // t3: first production tick

    const camp = [...chain.camps.values()][0];
    expect(chain.firstCampBuiltTick).toBe(1);
    expect(camp?.firstCutTick).toBe(3);
    expect(camp?.extracted).toBe(2);
    expect(chain.extractedByCamps).toBe(2);
    expect(chain.flowGap).toBe(0);
    expect(state.woodDeposits[cellKey(3, 3)]?.remaining).toBe(8);
    expect(chain.deposits.get("3,3")?.servedTicks).toBeGreaterThanOrEqual(1);
  });

  it("calls a staffed camp on an empty deposit a no-cut tick, not a cut", () => {
    const state = isolated();
    place(state, "lumberCamp", 4, 3);
    state.population = 1;
    state.woodDeposits[cellKey(3, 3)] = { remaining: 2, capacity: 10 };
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    const tick = (): void => {
      stepTicks(state, 1, flows);
      sampleWoodChain(chain, state, flows);
    };
    tick();
    tick();
    tick(); // cuts the last 2
    tick(); // staffed, deposit empty
    const camp = [...chain.camps.values()][0];
    expect(camp?.lastCutTick).toBe(3);
    expect(camp?.noCutTicks).toBe(1);
    expect(camp?.noDepositTicks).toBe(1);
    expect(state.woodDeposits[cellKey(3, 3)]?.remaining).toBe(0);
  });

  it("separates a pile nobody serves from a camp that cannot cut", () => {
    const state = isolated();
    // A second deposit far from every camp and from the anchor.
    const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter")!;
    const far = { x: center.x === 1 ? 18 : 1, y: center.y === 1 ? 18 : 1 };
    state.woodDeposits[cellKey(far.x, far.y)] = { remaining: 6, capacity: 6 };
    place(state, "lumberCamp", 4, 3);
    state.population = 1;
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    for (let i = 0; i < 3; i++) {
      stepTicks(state, 1, flows);
      sampleWoodChain(chain, state, flows);
    }
    const unserved = chain.deposits.get(cellKey(far.x, far.y));
    expect(unserved?.remaining).toBe(6);
    expect(unserved?.servedTicks).toBe(0);
    expect(unserved?.unservedTicks).toBe(chain.ticks);
    expect(chain.firstUnservedPileTick).toBe(1);
  });

  it("splits a shared deposit between the two camps that cut it", () => {
    const state = isolated();
    state.woodDeposits[cellKey(3, 3)] = { remaining: 40, capacity: 40 };
    place(state, "lumberCamp", 4, 3);
    place(state, "lumberCamp", 3, 4);
    state.population = 2;
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    for (let i = 0; i < 5; i++) {
      stepTicks(state, 1, flows);
      sampleWoodChain(chain, state, flows);
    }
    const summary = summarizeWoodChain(chain);
    expect(summary.camps).toHaveLength(2);
    expect(summary.campsOnSharedPile).toBe(2);
    expect(chain.sharedCellTicks).toBeGreaterThan(0);
    // Both camps really cut the same cell, and the total adds up to the flow.
    for (const camp of summary.camps) expect(camp.extracted).toBeGreaterThan(0);
    expect(chain.flowGap).toBe(0);
  });

  it("counts a staffed workshop without wood while a pile sits unserved", () => {
    const state = isolated();
    const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter")!;
    const far = { x: center.x === 1 ? 18 : 1, y: center.y === 1 ? 18 : 1 };
    state.woodDeposits[cellKey(far.x, far.y)] = { remaining: 6, capacity: 6 };
    const shop = place(state, "workshop", 6, 6);
    state.resources.wood = 0;
    stepTicks(state, 2); // operational
    const building = state.buildings[shop]!;
    building.staffed = true;
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    sampleWoodChain(chain, state, flows); // records the staffing flag
    sampleWoodChain(chain, state, flows); // the tick the shop works with no wood
    expect(chain.shopStaffedTicks).toBe(1);
    expect(chain.starvedTicks).toBe(1);
    expect(chain.starvedUnits).toBe(1);
    expect(chain.starvedUnservedPileTicks).toBe(1);
    expect(chain.woodIdleNoShopTicks).toBe(0);
  });

  it("calls the phase lag out: the tick's cut uses the previous assignment", () => {
    const state = isolated();
    const campId = place(state, "lumberCamp", 4, 3);
    state.population = 1;
    const chain = emptyWoodChain();
    const flows = emptyTickFlows();
    stepTicks(state, 2, flows);
    sampleWoodChain(chain, state, flows); // staffed flag written for next tick
    expect(state.buildings[campId]?.staffed).toBe(true);
    // Unstaff the camp for the NEXT assignment: the cut attributed to the tick
    // that just ran still happened — the production phases read the previous
    // assignment, which is exactly why the counter uses `prevStaffed`.
    state.buildings[campId]!.staffed = false;
    // Simulate the tick's extraction by hand, as the phase would have done.
    state.woodDeposits[cellKey(3, 3)]!.remaining -= 2;
    flows.woodProduced = 2;
    sampleWoodChain(chain, state, flows);
    const camp = [...chain.camps.values()][0];
    expect(camp?.lastCutTick).toBe(2);
    expect(chain.extractedByCamps).toBe(2);
  });
});
