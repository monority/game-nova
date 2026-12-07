import { describe, expect, it } from "vitest";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { forestProjection } from "@/domain/resource/forest.js";
import { depositLine, forestSummaryLine, woodLine } from "@/application/queries/forest.js";
import { getAlerts } from "@/application/queries/analysis.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";

/**
 * The wood system (2026-11-21): the projection must state what the tick will
 * actually do — extraction capped by reach, regrowth capped by room, and a
 * countdown that walks the real order instead of dividing the stock by a rate
 * that changes as cells empty.
 *
 * Fixtures place real buildings through the command layer; only `staffed` is
 * set by hand, because the assignment law is not under test here (jobs.test.ts
 * owns it) and running the tick would extract before the reading is taken.
 */

const CONFIG = {
  seed: "forest-test",
  width: 20,
  height: 20,
  woodDeposits: [{ x: 3, y: 3, amount: 10 }],
  stoneDeposits: [],
};

function baseState(config = CONFIG): GameState {
  const state = stockedState(config);
  stripToAnchor(state);
  state.population = 0;
  return state;
}

function place(state: GameState, type: "lumberCamp" | "park", x: number, y: number): string {
  mustOk(applyCommand(state, { kind: "placeBuilding", type, x, y }));
  const id = Object.keys(state.buildings).find((key) => {
    const building = state.buildings[key];
    return building?.type === type && building.x === x && building.y === y;
  });
  if (!id) throw new Error(`missing ${type} at ${x},${y}`);
  // The two-tick construction is tested where it belongs (buildings.test.ts);
  // this fixture reads the completed building.
  state.buildings[id]!.status = "operational";
  return id;
}

function staff(state: GameState, id: string): void {
  const building = state.buildings[id];
  if (!building) throw new Error("missing building");
  building.staffed = true;
}

describe("wood projection", () => {
  it("reads what a camp takes, and how long the ground lasts", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));

    const forest = forestProjection(state);
    expect(forest.remaining).toBe(10);
    expect(forest.capacity).toBe(10);
    expect(forest.extractionPerTick).toBe(2);
    expect(forest.regrowthPerTick).toBe(0);
    expect(forest.netPerTick).toBe(-2);
    // 10 wood at 2/tick, nothing put back.
    expect(forest.cuttingStopsInTicks).toBe(5);
    expect(forest.starvedCamps).toBe(0);
  });

  it("counts the ground down with an information line, not a warning", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));

    const woodAlerts = getAlerts(state).filter((a) => a.message.startsWith("Bois :"));
    expect(woodAlerts).toEqual([
      { severity: "info", message: "Bois : -2/tick · 10 dans le sol · 5 ticks de coupe restants" },
    ]);
  });

  it("counts down to the end of the CUT, not the end of the ground", () => {
    const state = baseState({
      seed: "forest-two-piles",
      width: 20,
      height: 20,
      woodDeposits: [
        { x: 3, y: 3, amount: 4 },
        { x: 15, y: 15, amount: 10 },
      ],
      stoneDeposits: [],
    });
    staff(state, place(state, "lumberCamp", 4, 3));

    const forest = forestProjection(state);
    expect(forest.remaining).toBe(14);
    expect(forest.extractionPerTick).toBe(2);
    // The camp empties its own pile in two ticks while ten units stay out of
    // reach: that is when the colony stops cutting. The walk used to stop on the
    // untouched pile (the total stopped moving) and read it as sustainable, so
    // the player got the warning without ever seeing a countdown.
    expect(forest.cuttingStopsInTicks).toBe(2);
  });

  it("a park with no deposit in reach grows nothing, and the line says so", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));
    const parkId = place(state, "park", 12, 12);

    const forest = forestProjection(state);
    expect(forest.regrowthPerTick).toBe(0);
    expect(forest.idleParks).toBe(1);
    expect(woodLine(state, state.buildings[parkId]!)).toBe(
      "Repousse : aucun gisement de bois adjacent (ne pousse pas)",
    );
  });

  it("one park halves the drain and settles the ground at its last unit", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));
    place(state, "park", 3, 4);

    const forest = forestProjection(state);
    expect(forest.extractionPerTick).toBe(2);
    expect(forest.regrowthPerTick).toBe(1);
    expect(forest.netPerTick).toBe(-1);
    // The ground falls to exactly one unit and stays there: extract 1, regrow 1.
    // A countdown of stock/|net| would have promised 10 ticks and been wrong.
    expect(forest.cuttingStopsInTicks).toBeNull();
  });

  it("two parks make the ground hold: no countdown, no alert", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));
    place(state, "park", 3, 4);
    place(state, "park", 2, 3);

    const forest = forestProjection(state);
    expect(forest.regrowthPerTick).toBe(2);
    expect(forest.netPerTick).toBe(0);
    expect(forest.cuttingStopsInTicks).toBeNull();

    const woodAlerts = getAlerts(state).filter((a) => a.message.startsWith("Bois :"));
    expect(woodAlerts).toEqual([]);
  });

  it("a park regrows into the room the camp opens, not the room it sees at rest", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));
    place(state, "park", 3, 4);

    const forest = forestProjection(state);
    expect(forest.remaining).toBe(forest.capacity);
    // At rest the ground is full and there is no room; the tick takes 2 first,
    // so the park does find room. The hover reports the standing state.
    expect(forest.parks[0]?.room).toBe(2);
    expect(forest.parks[0]?.regrowsPerTick).toBe(1);
    expect(depositLine(state, 3, 3)).toBe("Gisement de bois · 10/10 · 1 parc(s) en entretien · à pleine capacité");
  });

  it("an exhausted deposit still reads as a deposit, and the dry camp raises a warning", () => {
    const state = baseState();
    const campId = place(state, "lumberCamp", 4, 3);
    staff(state, campId);
    const deposit = state.woodDeposits["3,3"];
    if (!deposit) throw new Error("missing deposit");
    deposit.remaining = 0;

    const forest = forestProjection(state);
    expect(forest.starvedCamps).toBe(1);
    expect(forest.cuttingStopsInTicks).toBeNull();
    expect(woodLine(state, state.buildings[campId]!)).toBe(
      "Bois à portée : aucun · 0/tick (garde son ouvrier, ne produit rien)",
    );
    expect(depositLine(state, 3, 3)).toBe("Gisement de bois · 0/10");

    const alerts = getAlerts(state);
    expect(alerts).toContainEqual({
      severity: "warning",
      message: "Bois : 1 camp(s) sans gisement à portée",
    });
  });
});

describe("the anchor's trickle", () => {
  it("is dead when no deposit is orthogonal to the Colony Center", () => {
    const state = baseState();
    const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter");
    if (!center) throw new Error("missing anchor");

    const forest = forestProjection(state);
    expect(forest.centerBlocked).toBe(true);
    expect(forest.sites.find((s) => s.kind === "colonyCenter")?.perTick).toBe(0);
    expect(woodLine(state, center)).toBe("Ruissellement de bois : aucun gisement à portée (0/1 par tick)");
  });

  it("produces when the anchor does touch a deposit", () => {
    const state = baseState();
    const center = Object.values(state.buildings).find((b) => b.type === "colonyCenter");
    if (!center) throw new Error("missing anchor");
    // The generated world decides where the anchor sits; put the deposit where
    // the law looks for it rather than guessing a coordinate.
    state.woodDeposits = { [`${center.x},${center.y + 1}`]: { remaining: 4, capacity: 4 } };

    const forest = forestProjection(state);
    expect(forest.centerBlocked).toBe(false);
    expect(forest.extractionPerTick).toBe(1);
    expect(forest.cuttingStopsInTicks).toBe(4);
    expect(woodLine(state, center)).toBe("Ruissellement de bois : 4 à portée · +1/tick");
  });
});

describe("forest summary", () => {
  it("states stock, both flows and the horizon in one line", () => {
    const state = baseState();
    staff(state, place(state, "lumberCamp", 4, 3));
    place(state, "park", 3, 4);
    expect(forestSummaryLine(state)).toBe(
      "Bois : 10/10 dans le sol · 2/tick sorti · 1/tick repoussé · soutenable",
    );
  });
});
