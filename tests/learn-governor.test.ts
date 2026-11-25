import { describe, expect, it } from "vitest";
import type { WorldConfig } from "@/domain/world/world.js";
import {
  playGame,
  SELFPLAY_CONFIG,
  SHIPPED_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";
import { formatScore, scoreGame, worstObjectives, type GameScore } from "./selfplay.objectives.js";

/**
 * Step107 — the learner bench. Opt-in (`LEARN_GOVERNOR=1`), like the other
 * measuring benches: it is a report, not a gate.
 *
 * What it does, in one sentence: it hands the governor a handful of postures
 * it has never been allowed to try, plays the same seed with each, marks every
 * run with the objectives of `selfplay.objectives.ts`, and prints the
 * leaderboard — so "how should the AI play" becomes a measurement instead of
 * an argument between two comments.
 *
 * The posture space is small and finite on purpose (2 × 2 × 2 × 3 = 24, plus
 * the shipped player as a baseline): three decisions the shipped governor takes
 * once and can never revisit, and the order of the five growth groups
 * (Step108). Enumerating all of them is a complete search, so there is no
 * hill-climbing to tune and no randomness to seed. Bigger spaces (prices,
 * priorities inside a group) are a different step, and they need the owner's
 * call, not a search.
 *
 * Step107, second pass — the first leaderboard ranked nine postures on ONE
 * map, which is how a bench learns the map instead of the game. Three things
 * changed:
 *
 *  - the ranking is the MEAN over three maps of the same size but different
 *    seeds and deposit distances, and the table prints the worst map too: a
 *    posture that only wins at wood 2 cells from the start is a posture that
 *    wins on this map, and the spread says so instead of hiding it;
 *  - every run is marked twice (mid-run and at the horizon), because the
 *    failure this bench exists to catch — an industry asleep for 1 500 ticks —
 *    is a LATE collapse that a final-state mark can miss if something else
 *    happened to pay;
 *  - the table names the objective that costs each posture the most, so a
 *    losing row says why.
 *
 * Two notes the reader should keep:
 *  - the runs are 2 400 ticks and advance the age whenever the gate opens
 *    (`advance: "opportunist"`), because an AI that stops at Age 2 cannot be
 *    asked what it thinks of the Age-3 ladder;
 *  - the residence policy is part of the trial too (`never` vs `prefer`), so
 *    the bench can see whether a rung is worth the stone — the Step106
 *    question, now asked by the score rather than by hand.
 */

const ENABLED = import.meta.env.LEARN_GOVERNOR === "1";
const TICKS = 2400;
const MID_TICKS = 1200;

interface Candidate {
  tuning: GovernorTuning;
  residence: ResidenceUpgradePolicy;
}

function candidateLabel(c: Candidate): string {
  return (
    `ws:${c.tuning.workshops} get:${c.tuning.getters}` +
    ` houses:${c.residence} order:${c.tuning.ordering}`
  );
}

/** Complete space of the postures the governor may try (age advance fixed). */
const CANDIDATES: Candidate[] = [];
for (const workshops of ["shipped", "managed"] as const) {
  for (const getters of ["shipped", "managed"] as const) {
    for (const residence of ["never", "prefer"] as const) {
      for (const ordering of ["shipped", "foodFirst", "industryFirst"] as const) {
        CANDIDATES.push({
          tuning: { workshops, getters, advance: "opportunist", ordering },
          residence,
        });
      }
    }
  }
}

/**
 * Three maps, same 16×16 size and same 60/60 deposits, different seeds and
 * distances: the shipped layout, a mirror, and a far-corner variant. The
 * governor's placement scans for a free road-adjacent cell, so it needs no
 * map-specific knowledge — which is exactly the claim being tested.
 */
const MAPS: { name: string; config: WorldConfig }[] = [
  { name: "base", config: SELFPLAY_CONFIG },
  {
    name: "mirror",
    config: {
      ...SELFPLAY_CONFIG,
      seed: "selfplay-mirror",
      woodDeposits: [{ x: 10, y: 5, amount: 60 }],
      stoneDeposits: [{ x: 5, y: 10, amount: 60 }],
    },
  },
  {
    name: "far",
    config: {
      ...SELFPLAY_CONFIG,
      seed: "selfplay-far",
      woodDeposits: [{ x: 3, y: 3, amount: 60 }],
      stoneDeposits: [{ x: 12, y: 12, amount: 60 }],
    },
  },
];

interface Run {
  mid: GameScore;
  final: GameScore;
}

interface Row {
  label: string;
  runs: Map<string, Run>;
  mean: number;
  worst: number;
  worstMap: string;
}

describe.skipIf(!ENABLED)("learn the governor (Step107, opt-in)", () => {
  it(
    "ranks the postures the shipped player never tries, on three maps",
    () => {
      // The report asserts inside loops over maps and candidates, so pin their
      // size: a dataset that quietly shrank would make those loops vacuous.
      expect(MAPS).toHaveLength(3);
      expect(CANDIDATES).toHaveLength(24);

      const rows: Row[] = [];
      const play = (
        label: string,
        tuning: GovernorTuning,
        residence: ResidenceUpgradePolicy,
      ): Map<string, Run> => {
        const runs = new Map<string, Run>();
        for (const map of MAPS) {
          let mid: GameScore | undefined;
          const { state } = playGame(
            -1,
            false,
            24,
            24,
            false,
            (s) => {
              if (s.tick >= MID_TICKS && mid === undefined) mid = scoreGame(s);
            },
            map.config,
            TICKS,
            1,
            4,
            "conditional-wood",
            undefined,
            residence,
            tuning,
          );
          runs.set(map.name, { mid: mid ?? scoreGame(state), final: scoreGame(state) });
        }
        return runs;
      };

      const record = (label: string, runs: Map<string, Run>): void => {
        const totals = [...runs.values()].map((run) => run.final.total);
        const mean = totals.reduce((sum, value) => sum + value, 0) / totals.length;
        let worst = totals[0] ?? 0;
        let worstMap = MAPS[0]?.name ?? "base";
        for (const [name, run] of runs) {
          if (run.final.total <= worst) {
            worst = run.final.total;
            worstMap = name;
          }
        }
        rows.push({ label, runs, mean, worst, worstMap });
        const perMap = [...runs.entries()]
          .map(([name, run]) => `${name} ${run.final.total.toFixed(3)}`)
          .join(" · ");
        console.log(`${label.padEnd(56)} mean ${mean.toFixed(3)} (${perMap})`);
      };

      // The shipped player, to the letter: this is the baseline every posture
      // is compared with, and it must stay the reference even when it loses.
      record(
        "baseline · ws:shipped get:shipped houses:never order:shipped",
        play("baseline", SHIPPED_TUNING, "never"),
      );
      for (const candidate of CANDIDATES) {
        record(candidateLabel(candidate), play(candidateLabel(candidate), candidate.tuning, candidate.residence));
      }

      const ranked = [...rows].sort((a, b) => b.mean - a.mean || b.worst - a.worst);
      console.log(`\nStep107 leaderboard (${TICKS} ticks, ${MAPS.length} maps of 16x16):`);
      ranked.forEach((row, i) => {
        const base = row.runs.get("base")?.final;
        const slots = base?.rows.find((r) => r.id === "home")?.value ?? 0;
        const tools = base?.rows.find((r) => r.id === "tools")?.value ?? 0;
        const industry = base?.rows.find((r) => r.id === "industry")?.value ?? 0;
        const lost = base ? worstObjectives(base, 1)[0] : undefined;
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}` +
            ` (worst ${row.worst.toFixed(3)} on ${row.worstMap})  ${row.label}` +
            `  (base: pop ${base?.population ?? 0}, age ${base?.age ?? 0}, slots ${slots}, tools ${tools}, industry ${industry}` +
            `${lost ? `, biggest miss ${lost.id} −${lost.lost.toFixed(3)}` : ""})`,
        );
      });

      console.log("\nMid-run vs final (does the game hold?):");
      ranked.slice(0, 6).forEach((row) => {
        const cells = [...row.runs.entries()]
          .map(([name, run]) => `${name} ${run.mid.total.toFixed(3)}→${run.final.total.toFixed(3)}`)
          .join(" · ");
        console.log(`  ${row.label.padEnd(56)} ${cells}`);
      });

      const best = ranked[0];
      if (!best) throw new Error("no run");
      console.log("\nBest posture:");
      console.log("  " + best.label);
      const bestBase = best.runs.get("base")?.final;
      if (bestBase) {
        console.log("  " + formatScore(bestBase));
        console.log(
          "  worst objectives: " +
            worstObjectives(bestBase)
              .map((r) => `${r.id} −${r.lost.toFixed(3)} (${r.value.toFixed(1)}/${r.goal})`)
              .join(", "),
        );
      }

      // Sanity only: the mark is a 0..1 sum over declared objectives, and
      // every map must have produced a living colony — a map where the
      // governor starves is a broken trial, not a finding about postures.
      // Whether the best posture beats the baseline is the report's finding,
      // not an assertion: a bench that fails when it learns nothing is useless.
      for (const row of rows) {
        expect(row.runs.size).toBe(MAPS.length);
        for (const [name, run] of row.runs) {
          expect(run.final.total, `${row.label} on ${name}`).toBeGreaterThan(0);
          // The mark is a sum of 8 products, so an exact 1 can land one ulp
          // above it; the weights' own sum is pinned by the Step107 guard.
          expect(run.final.total, `${row.label} on ${name}`).toBeLessThanOrEqual(1 + 1e-9);
          expect(run.final.population, `${row.label} starved on ${name}`).toBeGreaterThan(0);
          expect(run.mid.total, `${row.label} mid on ${name}`).toBeGreaterThan(0);
        }
      }
    },
    900000,
  );
});
