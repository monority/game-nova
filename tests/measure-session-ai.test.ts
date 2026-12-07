import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { AGE_MILESTONES } from "@/content/progression.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import type { GameState } from "@/domain/simulation/state.js";
import { getAlerts } from "@/application/queries/analysis.js";
import {
  playGame,
  SHIPPED_TUNING,
  BEST_MEASURED_TUNING,
  BEST_MEASURED_RESIDENCE,
  ADAPTIVE_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";

/**
 * Step148 bench (opt-in): what does the repository's AI player do with the
 * session `docs/game/12-SESSION-CONTRACT.md` describes?
 *
 *   MEASURE_SESSION_AI=1 node node_modules/vitest/vitest.mjs run tests/measure-session-ai.test.ts
 *
 * The three named postures are played on the board the game boots
 * (`SHIPPED_WORLD_CONFIG`), not a bench fixture, for 600 ticks, one sample per
 * tick. The subject is the FIRST session — research, the Age 2 gate and the
 * transition — so the run is longer than the contract on purpose: it also shows
 * what the same player does immediately after the gate.
 *
 * Known harness limit, stated here because it bounds the reading: on this
 * 24×24 board the governor's camps and quarry end up without an adjacent road
 * (Step106's bench comment), so nothing after the gate is a claim about the
 * product.
 *
 * Re-measured Step163 (2026-12-07), and three of the Step148 claims had to
 * follow the law rather than the other way round:
 *  - the AI now builds BEFORE the gate (first hut at t2), because the day-0
 *    board ships its foraging grounds and the governor feeds them; the gate
 *    row therefore reads the AI's economy, not an untouched opening;
 *  - the door asks for 2 technologies and 24 buildings since Step154 (it asked
 *    3 when this bench was written), so the counts are read from
 *    `AGE_MILESTONES[1]` instead of being written twice;
 *  - the three postures no longer share the gate tick exactly (measured t33,
 *    t37, t43): the growth posture moves the 14th colonist, and the gate now
 *    asks for the age's economy. What survives is the contract's claim — every
 *    posture opens inside the first season.
 */

const ENABLED = import.meta.env.MEASURE_SESSION_AI === "1";
const TICKS = 600;
/** The contract's measured minimum, `tests/session-contract.test.ts`. */
const CONTRACT_MINIMUM = 50;
/** The contract's window: the door must open inside the first season. */
const FIRST_SEASON = 60;

/** The Age-1 door's own numbers, read from content — never written twice. */
const AGE1 = AGE_MILESTONES[1] ?? [];
const AGE1_BUILDINGS = AGE1.find((m) => m.dimension === "buildings")?.threshold ?? 0;
const AGE1_TECHS = AGE1.find((m) => m.dimension === "techs")?.threshold ?? 0;

interface Measured {
  name: string;
  /** Buildings standing at t=0 on this board, measured, never a magic number. */
  openingBuildings: number;
  firstBuild: { tick: number; type: string } | null;
  firstTech: number | null;
  firstGate: number | null;
  firstLoss: number | null;
  minPop: number;
  gate: {
    pop: number;
    food: number;
    money: number;
    techs: number;
    buildings: number;
    planks: number;
    pollution: number;
    water: number;
  } | null;
  end: {
    pop: number;
    age: number;
    techs: number;
    buildings: number;
    money: number;
    alerts: string[];
  } | null;
  finalTick: number;
}

function measure(
  name: string,
  tuning: GovernorTuning,
  residence: ResidenceUpgradePolicy,
): Measured {
  let baseline = -1;
  let buildings = 0;
  let techs = 0;
  let firstBuild: { tick: number; type: string } | null = null;
  let firstTech: number | null = null;
  let firstGate: number | null = null;
  let firstLoss: number | null = null;
  let minPop = Infinity;
  let gateState: GameState | null = null;
  let lastState: GameState | null = null;

  const { state } = playGame({
    stopEarly: false,
    housingCap: 14,
    growthCap: 24,
    onTick: (s: GameState) => {
      const count = Object.keys(s.buildings).length;
      if (baseline === -1) {
        baseline = count;
        buildings = count;
      }
      if (count > buildings) {
        if (firstBuild === null) {
          const fresh = Object.values(s.buildings).find(
            (b) => b.type !== "colonyCenter" && !b.id.startsWith("road"),
          );
          firstBuild = { tick: s.tick, type: fresh?.type ?? "?" };
        }
        buildings = count;
      }
      if (s.researchedTechs.length > techs) {
        if (firstTech === null) firstTech = s.tick;
        techs = s.researchedTechs.length;
      }
      if (canAdvanceAge(s) && firstGate === null) {
        firstGate = s.tick;
        gateState = structuredClone(s);
      }
      if (s.population < 10 && firstLoss === null) firstLoss = s.tick;
      minPop = Math.min(minPop, s.population);
      lastState = structuredClone(s);
    },
    config: SHIPPED_WORLD_CONFIG,
    tickBudget: TICKS,
    residencePolicy: residence,
    tuning,
  });

  const gate = gateState as GameState | null;
  const end = lastState as GameState | null;
  return {
    name,
    openingBuildings: baseline,
    firstBuild,
    firstTech,
    firstGate,
    firstLoss,
    minPop: minPop === Infinity ? state.population : minPop,
    gate: gate
      ? {
          pop: gate.population,
          food: Math.floor(gate.resources.food),
          money: Math.floor(gate.resources.money),
          techs: gate.researchedTechs.length,
          buildings: Object.keys(gate.buildings).length,
          planks: gate.resources.planks,
          pollution: gate.pollution,
          water: gate.resources.water,
        }
      : null,
    end: end
      ? {
          pop: end.population,
          age: end.age,
          techs: end.researchedTechs.length,
          buildings: Object.keys(end.buildings).length,
          money: Math.floor(end.resources.money),
          alerts: getAlerts(end).map((a) => a.message),
        }
      : null,
    finalTick: state.tick,
  };
}

describe.skipIf(!ENABLED)("session against the AI player (Step148, opt-in)", () => {
  const rows = [
    measure("shipped", SHIPPED_TUNING, "never"),
    measure("best measured", BEST_MEASURED_TUNING, BEST_MEASURED_RESIDENCE),
    measure("adaptive", ADAPTIVE_TUNING, "prefer"),
  ];

  it("prints the measurement table", () => {
    const header =
      "| posture | 1er achat | porte | 1re constr. | pop | argent | bât. | planches | pollution | perte | fin t=600 |\n" +
      "|---|---|---|---|---|---|---|---|---|---|---|\n";
    const body = rows
      .map((r) => {
        const g = r.gate;
        const e = r.end;
        return `| ${r.name} | t${r.firstTech ?? "—"} | t${r.firstGate ?? "—"} | ${
          r.firstBuild ? `t${r.firstBuild.tick} ${r.firstBuild.type}` : "—"
        } | ${g?.pop ?? "—"} | ${g?.money ?? "—"} $ | ${g?.buildings ?? "—"}/${
          r.openingBuildings
        } | ${
          g?.planks ?? "—"
        } | ${g?.pollution ?? "—"} | ${r.firstLoss === null ? "0" : `t${r.firstLoss}`} | ${
          e ? `âge ${e.age} · pop ${e.pop} · ${e.buildings} bât. · ${e.money} $` : "—"
        } |`;
      })
      .join("\n");
    const ratio = rows[0]?.firstGate ? (rows[0].firstGate / CONTRACT_MINIMUM).toFixed(1) : "?";
    console.log(
      `Step148 — session IA (contrat : porte à t${CONTRACT_MINIMUM}, ratio ${ratio}×)\n` +
        header +
        body,
    );
    expect(rows).toHaveLength(3);
  });

  it("keeps the session claims the bench measures", () => {
    for (const row of rows) {
      expect(row.firstLoss, `${row.name} lost a colonist`).toBe(null);
      expect(row.firstGate, `${row.name} never opens the gate`).not.toBe(null);
      // The session contract's claim: the door opens inside the first season.
      expect(row.firstGate, `${row.name} opened the gate late`).toBeLessThanOrEqual(
        FIRST_SEASON,
      );
      // The gate is met on the age's own terms, and the AI got there by
      // playing the economy — its footprint only grew.
      expect(
        row.gate?.buildings ?? 0,
        `${row.name} opened below the age's building floor`,
      ).toBeGreaterThanOrEqual(AGE1_BUILDINGS);
      expect(
        row.gate?.buildings ?? 0,
        `${row.name} never built anything before the gate`,
      ).toBeGreaterThanOrEqual(row.openingBuildings);
      expect(
        row.gate?.techs ?? 0,
        `${row.name} opened below the age's technology floor`,
      ).toBeGreaterThanOrEqual(AGE1_TECHS);
    }
    // The gate tick now follows the growth posture (the door asks for 14
    // colonists), so the shared-tick claim of Step148 no longer holds; the
    // contract's window is what all three postures must respect, asserted
    // above per row.
  });
});
