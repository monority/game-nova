import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { cellKey } from "@/domain/shared/cells.js";
import { adjacentFree, freeCell, mustOk } from "./helpers.js";

/**
 * The session contract, executable (Step147 C6).
 *
 * `docs/game/12-SESSION-CONTRACT.md` §1–§3 makes four claims about the shipped
 * opening. They were measured by hand on 2026-12-04; this file is the same
 * measurement, so a balance change cannot silently make the page false:
 *
 *   a. the untouched opening survives 120 ticks (through winter) with all ten
 *      colonists — "no colonist lost" is a guard, not the challenge;
 *   b. the cheapest line that opens the Age 1 gate OPENS THE WOOD CHAIN first:
 *      two farms and one lumber camp, three gathering huts stood down to staff
 *      them, then the three technologies as the timber arrives. Since Step152
 *      the door to the wood chain is AGRICULTURE: ten mouths need ten posts to
 *      the tick, so the hand that works the camp has to be freed by a farm
 *      (three mouths per hand) — the age's answer is the farm, not the extra
 *      hut (measured on this line: gate at tick ~15);
 *   c. the passive line does NOT reach the gate, because the gate asks for
 *      three technologies;
 *   d. the timber is REQUIRED: research alone never finishes, because the
 *      opening ships 12 wood and cuts none — the second technology is never
 *      affordable (measured: one technology bought, gate closed after 120
 *      ticks). §3's "no building is required" sentence died with Step151.
 *
 * Step151 (2026-12-04) moved the Age-1 price from money to timber. This file
 * followed the law, not the other way round: the line that used to be
 * research-only now has to open the camp, and the four claims above are the
 * re-measured ones.
 *
 * The board is `SHIPPED_WORLD_CONFIG`, the one the game boots, not a fixture.
 * The guard on the tick is one season (60), not the measured 14: the claim P2
 * displays is "one season", and a small yield tweak should not repaint it.
 */

const SESSION_TICKS = 120;
/** The gate must open within the first season (measured: tick 14). */
const FIRST_SEASON = 60;


function boot(): GameState {
  return createInitialState(SHIPPED_WORLD_CONFIG);
}

/** Advance one tick at a time so the population floor is observable. */
function runTicks(state: GameState, ticks: number): number {
  let floor = state.population;
  for (let i = 0; i < ticks; i++) {
    stepTicks(state, 1);
    if (state.population < floor) floor = state.population;
  }
  return floor;
}

function research(state: GameState, techId: string): void {
  mustOk(applyCommand(state, { kind: "researchTech", techId }));
}

/**
 * The cheapest line: buy each technology as soon as the stock can pay it.
 * Since Step151 an Age-1 technology is paid in TIMBER, not in money (there is
 * no money before Age 2), so the line waits on the price the catalogue names.
 */
function researchAll(state: GameState, ids: readonly string[]): void {
  for (const techId of ids) {
    const price = TECH_DEFINITIONS[techId];
    if (!price) throw new Error(`unknown tech ${techId}`);
    while (state.resources.wood < price.woodCost || state.resources.money < price.cost) {
      stepTicks(state, 1);
      if (state.tick > SESSION_TICKS) {
        throw new Error(`no stock for ${techId} by tick ${state.tick}`);
      }
    }
    research(state, techId);
  }
}

/**
 * The cheapest opening of the wood chain (re-measured 2026-12-04, Step152): two
 * farms on free cells, each with the road cell that makes it a workplace; a
 * camp on the shipped deposit at (4,4) with its own road; and three gathering
 * huts stood down, because every colonist is otherwise feeding the colony or
 * drawing water, and a camp nobody staffs cuts nothing.
 */
function openTheWood(state: GameState): void {
  // Step152 — the Stone Age line. Ten colonists fill ten posts (five huts, five
  // wells) exactly, so nothing can be built on top: a hand only comes free by
  // replacing a two-mouth hut with a three-mouth farm. Two farms buy the three
  // hands the camp and the new fields need.
  for (let i = 0; i < 2; i++) {
    const spot = freeCell(state);
    const road = adjacentFree(state, spot.x, spot.y);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: spot.x, y: spot.y }));
  }
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "lumberCamp", x: 5, y: 4 }));
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(5, 5)] }));
  // Three huts stand down: two hands for the farms, one for the camp.
  const huts = Object.values(state.buildings).filter((b) => b.type === "gatheringHut");
  for (const hut of huts.slice(0, 3)) {
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: hut.id, active: false }));
  }
}

const TECHS = ["cropRotation", "masonry", "tradeRoutes"] as const;

describe("session contract (docs/game/12-SESSION-CONTRACT.md)", () => {
  it("passive line: 120 ticks through winter, no colonist lost", () => {
    const state = boot();
    const floor = runTicks(state, SESSION_TICKS);

    expect(state.tick).toBe(SESSION_TICKS);
    expect(floor, "a colonist was lost without a single command").toBe(10);
    expect(state.population).toBe(10);
  });

  it("active line: the wood chain plus research opens the Age 2 gate within the first season", () => {
    const state = boot();
    openTheWood(state);
    researchAll(state, TECHS);

    expect(state.tick, "the gate did not open inside the first season").toBeLessThanOrEqual(
      FIRST_SEASON,
    );
    expect(state.researchedTechs).toHaveLength(3);
    expect(state.population).toBe(10);
    expect(state.resources.food).toBeGreaterThanOrEqual(30);
    expect(canAdvanceAge(state), "the gate is not open on the wood-and-research line").toBe(true);

    mustOk(applyCommand(state, { kind: "advanceAge" }));
    expect(state.age).toBe(2);
  });

  it("passive line does not reach Age 2: the gate asks for research", () => {
    const state = boot();
    runTicks(state, SESSION_TICKS);

    expect(state.researchedTechs).toHaveLength(0);
    expect(canAdvanceAge(state)).toBe(false);
    expect(applyCommand(state, { kind: "advanceAge" }).ok).toBe(false);
  });

  it("the timber is required: research alone never finishes the gate", () => {
    const state = boot();
    const day0 = Object.keys(state.buildings).sort();
    // Buy whatever the timber permits, tick after tick. The opening ships 12
    // wood and cuts none, so the first technology spends the stock and the
    // second is never affordable: the line stalls, it does not fail loudly.
    const bought: string[] = [];
    for (let i = 0; i < SESSION_TICKS; i++) {
      const next = TECHS.find((tech) => !state.researchedTechs.includes(tech));
      const price = next ? TECH_DEFINITIONS[next] : undefined;
      if (next && price && state.resources.wood >= price.woodCost) {
        research(state, next);
        bought.push(next);
      }
      stepTicks(state, 1);
    }

    expect(Object.keys(state.buildings).sort(), "a building was built").toEqual(day0);
    expect(bought).toEqual(["cropRotation"]);
    expect(canAdvanceAge(state), "research alone opened the gate").toBe(false);
  });
});
