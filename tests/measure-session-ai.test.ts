import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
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
 * product. Before the gate the player builds nothing at all, so the session
 * numbers are unaffected.
 */

const ENABLED = import.meta.env.MEASURE_SESSION_AI === "1";
const TICKS = 600;
/** The contract's measured minimum, `tests/session-contract.test.ts`. */
const CONTRACT_MINIMUM = 50;

interface Measured {
  name: string;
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
        } | ${g?.pop ?? "—"} | ${g?.money ?? "—"} $ | ${g?.buildings ?? "—"} | ${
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
      // Research alone opens the gate: the day-0 colony, untouched.
      expect(row.gate?.buildings, `${row.name} had already built`).toBe(24);
      expect(row.gate?.techs, `${row.name} did not buy three technologies`).toBe(3);
      expect(row.gate?.planks, `${row.name} spent starting planks`).toBe(12);
    }
    // All postures share the gate tick: the session is decided by the banking
    // rule, not by the growth posture.
    expect(new Set(rows.map((r) => r.firstGate)).size).toBe(1);
  });
});
