import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { START_KIT } from "@/content/openings.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { mustOk } from "./helpers.js";
import { SHIPPED_TUNING, playGame } from "./selfplay.governor.js";

/**
 * The session contract, executable (Step147 C6, re-measured Step167-bis).
 *
 * `docs/game/12-SESSION-CONTRACT.md` §1–§3 makes four claims about the shipped
 * opening. Since Step167 the shipped opening is the EMPTY VILLAGE — the player
 * places the Center — so this file measures that board, not the D2 benchmark:
 *
 *   a. the untouched village survives 120 ticks with its five colonists — the
 *      five come from the kit, and with no house nobody has a roof, so the bar
 *      starts at 0 % and the discontent countdown runs (240 ticks); "no
 *      colonist lost" is a guard, not the challenge;
 *   b. the reference player opens the Age-1 gate INSIDE THE FIRST SEASON. The
 *      door asks 20 colonists and the 70 % band held for 30 ticks (Step167 P4)
 *      — no technology, no treasury. Measured on this board: `ready@35`, with
 *      27 colonists at 100 % and the reserve intact;
 *   c. the passive line does NOT open the gate: with no house the village also
 *      never grows, so `canAdvanceAge` stays false and the command is refused;
 *   d. research alone never opens it either: the village ships timber, so the
 *      first technologies are affordable, and buying them changes neither the
 *      people nor the roofs — the door still asks for a village.
 *
 * Step151 (2026-12-04) moved the Age-1 price from money to timber; Step154
 * moved `tradeRoutes` to Age 2; Step167 P4 replaced the research race with the
 * age's own economy. This file follows the law, not the other way round.
 *
 * The board is `SHIPPED_WORLD_CONFIG`, the one the game boots, not a fixture.
 * The guard on the tick is one season (60), not the measured 35: the claim P2
 * displays is "one season", and a small yield tweak should not repaint it.
 */

const SESSION_TICKS = 120;
/** The gate must open within the first season (measured: tick 35). */
const FIRST_SEASON = 60;
/** The Age-1 door (content/progression.ts): floors of the two milestones. */
const GATE_POPULATION = 20;
const GATE_SATISFACTION = 70;
const GATE_HELD_TICKS = 30;

function boot(): GameState {
  return createInitialState(SHIPPED_WORLD_CONFIG, { opening: "village" });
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
  it("passive line: 120 ticks cost exactly one colonist, announced by the gauge (Step169)", () => {
    const state = boot();
    const floor = runTicks(state, SESSION_TICKS);

    expect(state.tick).toBe(SESSION_TICKS);
    // Step169: the village ships nothing, so a player who does nothing sits at
    // 0 % and the gauge announces the departure before it happens. One colon
    // leaves at tick 91 — never a wipe, and never a surprise.
    expect(floor, "a passive village lost more than one colonist").toBe(START_KIT.population - 1);
    expect(state.population).toBe(START_KIT.population - 1);
    expect(state.satisfaction).toBe(0);
    // Nothing is produced and five mouths eat the Center's trickle: the granary
    // is empty, and nobody dies of it (Step169).
    expect(state.resources.food).toBe(0);
  });

  it("active line: the player opens the Age-1 gate within the first season", () => {
    // The gate is read at the tick it opens, before the player's advance: the
    // end of a 120-tick run is an Age-2 colony with more research and a lower
    // granary, which is not what the door asks.
    const gate: { state?: GameState } = {};
    const { state, phases } = playGame({
      opening: "village",
      stopEarly: true,
      config: SHIPPED_WORLD_CONFIG,
      tickBudget: SESSION_TICKS,
      // The Age-1 door asks 20 people; the governor's default cap (14 beds) is
      // the old D2 size and would measure a door that cannot open.
      housingCap: 24,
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
    expect(opened.population).toBeGreaterThanOrEqual(GATE_POPULATION);
    expect(opened.satisfaction).toBeGreaterThanOrEqual(GATE_SATISFACTION);
    expect(opened.satisfactionPalierTicks).toBeGreaterThanOrEqual(GATE_HELD_TICKS);
    // §1's win condition: the player reaches Age 2 "with every colonist they
    // started with". The five from the kit are all still there, and the
    // banner's bilan reads that against the baseline.
    expect(opened.ageStartPopulation).toBe(START_KIT.population);
    expect(opened.population, "a starting colonist was lost").toBeGreaterThanOrEqual(
      opened.ageStartPopulation,
    );
    // Crossing the door sets the next age's baseline to the colony that crossed.
    expect(state.age).toBe(2);
    expect(state.ageStartPopulation).toBe(opened.population);
  });

  it("passive line does not reach Age 2: the door asks for a village", () => {
    const state = boot();
    runTicks(state, SESSION_TICKS);

    expect(state.population).toBe(START_KIT.population - 1);
    expect(canAdvanceAge(state)).toBe(false);
    expect(applyCommand(state, { kind: "advanceAge" }).ok).toBe(false);
  });

  it("the village is required: research alone never finishes the gate", () => {
    const state = boot();
    const day0 = Object.keys(state.buildings).sort();
    // Step169: the village ships no timber at all, so the fixture funds the
    // research it is about. Both Age-1 technologies are affordable — and they
    // change neither the people nor the roofs the door asks about.
    state.resources.wood = 60;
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
    expect(bought.length, "no technology was affordable").toBeGreaterThan(0);
    // Step169 : la recherche ne nourrit personne. Sans ferme ni puits la jauge
    // tombe à zéro et, au bout de 90 ticks, un colon s'en va — la colonie perd
    // une bouche, et la porte reste fermée pour autant.
    expect(state.population).toBe(START_KIT.population - 1);
    expect(canAdvanceAge(state), "research alone opened the gate").toBe(false);
  });
});
