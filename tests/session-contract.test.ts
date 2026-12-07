import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { mustOk } from "./helpers.js";
import { SHIPPED_TUNING, playGame } from "./selfplay.governor.js";

/**
 * The session contract, executable (Step147 C6, re-measured Step154).
 *
 * `docs/game/12-SESSION-CONTRACT.md` §1–§3 makes four claims about the shipped
 * opening. This file is the same measurement, so a balance change cannot
 * silently make the page false:
 *
 *   a. the untouched opening survives 120 ticks (through winter) with all ten
 *      colonists — "no colonist lost" is a guard, not the challenge;
 *   b. the reference player opens the Age-1 gate INSIDE THE FIRST SEASON. Since
 *      Step154 the door asks for 14 colonists, 24 buildings, 100 food and two
 *      technologies — the age's own economy, not a research race — and the
 *      player the repository ships reaches it at **t37** (measured on this
 *      board: 17 colonists, 38 buildings, 2 technologies, 100 food; the
 *      "14 colonists, 34 buildings" this comment used to cite is **t30**);
 *   c. the passive line does NOT reach the gate: it researches nothing and
 *      never grows past the opening's ten beds;
 *   d. the timber is REQUIRED: research alone never finishes. The opening ships
 *      12 wood and cuts none, so the first technology spends the stock and the
 *      second is never affordable.
 *
 * Step151 (2026-12-04) moved the Age-1 price from money to timber; Step154
 * (2026-12-05) moved `tradeRoutes` to Age 2 and replaced the three-tech race
 * with the age's economy. This file followed the law, not the other way round.
 *
 * The board is `SHIPPED_WORLD_CONFIG`, the one the game boots, not a fixture.
 * The guard on the tick is one season (60), not the measured 37: the claim P2
 * displays is "one season", and a small yield tweak should not repaint it.
 */

const SESSION_TICKS = 120;
/** The gate must open within the first season (measured: tick 37). */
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

const TECHS = ["cropRotation", "masonry"] as const;

describe("session contract (docs/game/12-SESSION-CONTRACT.md)", () => {
  it("passive line: 120 ticks through winter, no colonist lost", () => {
    const state = boot();
    const floor = runTicks(state, SESSION_TICKS);

    expect(state.tick).toBe(SESSION_TICKS);
    expect(floor, "a colonist was lost without a single command").toBe(10);
    expect(state.population).toBe(10);
  });

  it("active line: the player opens the Age-1 gate within the first season", () => {
    // The gate is read at the tick it opens, before the player's advance: the
    // end of a 120-tick run is an Age-2 colony with more research and a lower
    // granary (measured: food 77 at t120), which is not what the door asks.
    const gate: { state?: GameState } = {};
    const { state, phases } = playGame({
      stopEarly: false,
      housingCap: 24,
      growthCap: 24,
      config: SHIPPED_WORLD_CONFIG,
      tickBudget: SESSION_TICKS,
      tuning: SHIPPED_TUNING,
      onTick: (tickState) => {
        if (!gate.state && canAdvanceAge(tickState)) gate.state = structuredClone(tickState);
      },
    });

    const ready = phases.find((phase) => phase.startsWith("ready@"));
    expect(ready, `the gate did not open (phases: ${phases.join(", ")})`).toBeDefined();
    expect(Number(ready?.split("@")[1]), "the gate did not open inside the first season").toBeLessThanOrEqual(
      FIRST_SEASON,
    );
    const opened = gate.state;
    if (!opened) throw new Error("the gate state was never captured");
    expect(opened.age).toBe(1);
    expect(opened.population).toBeGreaterThanOrEqual(14);
    expect(opened.resources.food).toBeGreaterThanOrEqual(100);
    // The door really is the one the page names: the two Age-1 technologies.
    expect([...opened.researchedTechs].sort()).toEqual([...TECHS].sort());
    // §1's win condition, read at last (Step158 lot C): the player reaches
    // Age 2 "with every colonist they started with". The opening's ten are
    // all still there, and the banner's bilan reads that against the baseline.
    expect(opened.ageStartPopulation).toBe(10);
    expect(opened.population, "a starting colonist was lost").toBeGreaterThanOrEqual(
      opened.ageStartPopulation,
    );
    // Crossing the door sets the next age's baseline to the colony that crossed.
    expect(state.age).toBe(2);
    expect(state.ageStartPopulation).toBe(opened.population);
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
