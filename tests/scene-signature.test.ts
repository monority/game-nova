import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { createInitialState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { sceneSignatures } from "@/renderer/scene/signature.js";
import { freeCell, mustOk, stockedState } from "./helpers.js";

/**
 * The renderer's rebuild cache (Step105) is only as safe as this signature: a
 * tick that changes nothing visible must compare equal, and every fact a mesh
 * reads must make it differ. A missed input here is a stale scene — a house
 * that still looks level 1, a building that disappeared but is still drawn —
 * so the test walks the inputs one by one.
 */

const CONFIG = {
  seed: "scene-signature",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 1, y: 1, amount: 10 }],
};

function opening(): GameState {
  return stockedState(CONFIG);
}

function firstHouse(state: GameState): string {
  const id = Object.keys(state.buildings).find(
    (key) => state.buildings[key]?.type === "residence",
  );
  if (!id) throw new Error("no house");
  return id;
}

describe("scene signature (rebuild cache)", () => {
  it("stays equal across a tick that only moves stocks and the clock", () => {
    const state = opening();
    const before = sceneSignatures(state, "none").buildings;

    state.tick += 1;
    state.resources.food -= 1;
    state.resources.money += 3;

    expect(sceneSignatures(state, "none").buildings).toBe(before);
  });

  it("changes when a house gains a level (Step167 P2: written by the tick, not bought)", () => {
    const state = opening();
    const id = firstHouse(state);
    const house = state.buildings[id];
    if (!house) throw new Error("no house");
    house.level = 3;

    expect(sceneSignatures(state, "none").buildings).not.toBe(sceneSignatures(opening(), "none").buildings);
  });

  it("changes when a building is mothballed or its staffing flips", () => {
    const state = opening();
    const before = sceneSignatures(state, "none").buildings;
    const id = firstHouse(state);

    mustOk(applyCommand(state, { kind: "setBuildingActive", id, active: false }));
    expect(sceneSignatures(state, "none").buildings).not.toBe(before);

    mustOk(applyCommand(state, { kind: "setBuildingActive", id, active: true }));
    const house = state.buildings[id];
    if (!house) throw new Error("house vanished");
    house.staffed = !house.staffed;
    expect(sceneSignatures(state, "none").buildings).not.toBe(before);
  });

  it("changes with the overlay, the age and a shrinking deposit", () => {
    const state = opening();
    const before = sceneSignatures(state, "none");

    expect(sceneSignatures(state, "staffing").buildings).not.toBe(before.buildings);

    // the age repaints the roads, not the buildings. The stocked fixture is an
    // Age-2 colony (Step151), so the stone age is the state that has to move.
    state.age = 1;
    const stoneRoads = sceneSignatures(state, "none").roads;
    expect(stoneRoads).not.toBe(before.roads);
    expect(sceneSignatures(state, "none").buildings).toBe(before.buildings);
    state.age = 2;

    const cell = Object.keys(state.woodDeposits)[0];
    if (!cell) throw new Error("no wood deposit");
    const deposit = state.woodDeposits[cell];
    if (!deposit) throw new Error("deposit vanished");
    deposit.remaining -= 1;
    // a shrinking pile rebuilds the piles and nothing else
    expect(sceneSignatures(state, "none").deposits).not.toBe(before.deposits);
    expect(sceneSignatures(state, "none").buildings).toBe(before.buildings);
  });

  it("changes when a road appears", () => {
    const state = opening();
    const before = sceneSignatures(state, "none").buildings;
    const spot = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [`${String(spot.x)},${String(spot.y)}`] }));

    expect(sceneSignatures(state, "none").buildings).not.toBe(before);
  });

  it("reads the shipped opening the same way twice", () => {
    expect(sceneSignatures(createInitialState(CONFIG), "none").buildings).toBe(
      sceneSignatures(createInitialState(CONFIG), "none").buildings,
    );
  });
});
