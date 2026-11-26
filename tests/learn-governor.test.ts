import { describe, expect, it } from "vitest";
import {
  BENCH_MAPS,
  playGame,
  SHIPPED_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";
import {
  formatScore,
  scoreGame,
  worstObjectives,
  type GameScore,
  type GoalOverrides,
} from "./selfplay.objectives.js";
import type { GameState } from "@/domain/simulation/state.js";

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
 *  - the residence policy is part of the trial too (`never`, `prefer`,
 *    `depth`), so the bench can see whether a rung is worth the stone — the
 *    Step106 question, now asked by the score rather than by hand — and
 *    whether hoisting one house at a time (Step111) is worth more than
 *    spreading the stone.
 *
 * Step113 — the bench now plays the game the player gets. Until this step the
 * maps carried the self-play seed's 60 stone and 60 wood, i.e. a third of the
 * shipped stone (Step112: 3 × 240) and three fifths of its wood, so every
 * ranking was measured on a map where the ladder is a wall and the forest has
 * no room to regrow. The three maps now carry the shipped budget (720 stone,
 * 100 wood over two deposits), and `depth` joins the trial: Step111 measured
 * that the breadth-first order never reaches the last rung, so a learner that
 * cannot try the order that does was ranking a ladder it could not climb.
 */

const ENABLED = import.meta.env.LEARN_GOVERNOR === "1";
const TICKS = 2400;
const MID_TICKS = 1200;

/**
 * Step109: a what-if target set, not a proposal and not a default. The same
 * games are re-marked with it, so the question "if the bar were higher, would
 * the same posture still win?" gets an answer before the owner touches a
 * declared target. Industry stays 6 (one camp, one quarry and four workshops is
 * the ceiling the workshop cap allows) and money stays absent.
 *
 * Step110 moved the population target to the ladder, so `people` is gone from
 * here and `ladder` takes its place: 27 is nine houses at the top rung.
 */
const STRICTER: GoalOverrides = {
  feed: 8,
  drink: 3,
  ladder: 27,
  home: 36,
  techs: 8,
  tools: 12,
};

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
    for (const residence of ["never", "prefer", "depth"] as const) {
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
 * Step114 — the intelligent order, measured against the written ones.
 *
 * `urgency` is not a sequence a bench can enumerate: it asks the colony every
 * tick what it is short of (see `urgencyOrder`). So it is not a 37th written
 * order, it is a different kind of player, and the fair comparison is the same
 * three switches and the same three residence policies with the order left to
 * the player: 2 × 2 × 3 = 12 runs.
 *
 * Step115 adds a second computed order, `layered` (the reference hierarchy of
 * The Crust and Kingdoms Reborn: what kills first, then the means, then
 * shelter, then comfort), so the same 12 postures are played twice on the same
 * boards — 24 — and the two readings can be ranked against each other rather
 * than against a hunch. Listed separately so the fixed space stays a complete
 * 36 and this trial says exactly what it adds.
 */
const ADAPTIVE_CANDIDATES: Candidate[] = [];
for (const workshops of ["shipped", "managed"] as const) {
  for (const getters of ["shipped", "managed"] as const) {
    for (const residence of ["never", "prefer", "depth"] as const) {
      for (const ordering of ["urgency", "layered"] as const) {
        ADAPTIVE_CANDIDATES.push({
          tuning: { workshops, getters, advance: "opportunist", ordering },
          residence,
        });
      }
    }
  }
}

/**
 * Three maps, same 16×16 size and the shipped budget, different seeds and
 * distances: the shipped layout, a mirror, and a far-corner variant. The
 * governor's placement scans for a free road-adjacent cell, so it needs no
 * map-specific knowledge — which is exactly the claim being tested.
 *
 * Step113: the budget is the shipped one — 3 × 240 stone (Step112) and 100 wood
 * over two deposits (60 + 40, `src/app/boot.ts`) — because a learner ranked on
 * 60 stone and 60 wood was learning a map the player never plays.
 */
// Step114: the maps now live in `selfplay.governor.ts` (`BENCH_MAPS`) so the
// Step114 guard plays exactly these three boards. They were introduced here in
// Step113 and moved, unchanged, when a guard needed them.
const MAPS = BENCH_MAPS;

interface Run {
  mid: GameScore;
  final: GameScore;
  /** Step109: kept so the same game can be re-marked against other targets. */
  state: GameState;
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
      expect(CANDIDATES).toHaveLength(36);
      expect(ADAPTIVE_CANDIDATES).toHaveLength(24);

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
          runs.set(map.name, { mid: mid ?? scoreGame(state), final: scoreGame(state), state });
        }
        return runs;
      };

      /** The mean and worst map of a set of runs, under any target set. */
      const summarize = (
        label: string,
        runs: Map<string, Run>,
        goals: GoalOverrides = {},
      ): Row => {
        const totals = [...runs.entries()].map(([name, run]) => ({
          name,
          total: scoreGame(run.state, goals).total,
        }));
        const mean = totals.reduce((sum, cell) => sum + cell.total, 0) / totals.length;
        let worst = totals[0]?.total ?? 0;
        let worstMap = totals[0]?.name ?? "base";
        for (const cell of totals) {
          if (cell.total <= worst) {
            worst = cell.total;
            worstMap = cell.name;
          }
        }
        return { label, runs, mean, worst, worstMap };
      };

      const record = (label: string, runs: Map<string, Run>): void => {
        const row = summarize(label, runs);
        rows.push(row);
        const perMap = [...runs.entries()]
          .map(([name, run]) => `${name} ${run.final.total.toFixed(3)}`)
          .join(" · ");
        console.log(`${label.padEnd(56)} mean ${row.mean.toFixed(3)} (${perMap})`);
      };

      // The shipped player, to the letter: this is the baseline every posture
      // is compared with, and it must stay the reference even when it loses.
      const BASELINE_LABEL = "baseline · ws:shipped get:shipped houses:never order:shipped";
      record(BASELINE_LABEL, play("baseline", SHIPPED_TUNING, "never"));
      for (const candidate of CANDIDATES) {
        record(candidateLabel(candidate), play(candidateLabel(candidate), candidate.tuning, candidate.residence));
      }
      // Step114: the same switches with the order worked out every tick.
      for (const candidate of ADAPTIVE_CANDIDATES) {
        record(candidateLabel(candidate), play(candidateLabel(candidate), candidate.tuning, candidate.residence));
      }

      const ranked = [...rows].sort((a, b) => b.mean - a.mean || b.worst - a.worst);
      console.log(`\nStep107 leaderboard (${TICKS} ticks, ${MAPS.length} maps of 16x16):`);
      ranked.forEach((row, i) => {
        const base = row.runs.get("base")?.final;
        const slots = base?.rows.find((r) => r.id === "home")?.value ?? 0;
        const ladder = base?.rows.find((r) => r.id === "ladder")?.value ?? 0;
        const tools = base?.rows.find((r) => r.id === "tools")?.value ?? 0;
        const industry = base?.rows.find((r) => r.id === "industry")?.value ?? 0;
        const lost = base ? worstObjectives(base, 1)[0] : undefined;
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}` +
            ` (worst ${row.worst.toFixed(3)} on ${row.worstMap})  ${row.label}` +
            `  (base: pop ${base?.population ?? 0}, age ${base?.age ?? 0}, slots ${slots}, top rung ${ladder}, tools ${tools}, industry ${industry}` +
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

      // Step109: does the ranking survive stricter targets? Same games, same
      // states, only the targets moved. A posture that wins because a granary of
      // five ticks pays as much as a granary of forty is winning on the target,
      // not on the colony — this table is how the owner can see that before
      // deciding to move a declared target.
      const stricterRanked = rows
        .map((row) => summarize(row.label, row.runs, STRICTER))
        .sort((a, b) => b.mean - a.mean || b.worst - a.worst);
      console.log(
        `\nStep109 — the same ${rows.length * MAPS.length} games re-marked against stricter targets:`,
      );
      stricterRanked.slice(0, 10).forEach((row, i) => {
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}` +
            ` (worst ${row.worst.toFixed(3)} on ${row.worstMap})  ${row.label}`,
        );
      });
      const rankOf = (label: string): number =>
        stricterRanked.findIndex((row) => row.label === label) + 1;
      console.log(
        `  shipped player: rank ${rankOf(BASELINE_LABEL)} of ${stricterRanked.length}` +
          ` (${stricterRanked[rankOf(BASELINE_LABEL) - 1]?.mean.toFixed(3) ?? "–"})`,
      );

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

      // Step109: how far past each target the winner actually is — value over
      // declared goal, so 1.00 means "just met" and 4.00 means "the target is a
      // quarter of what this colony already holds".
      console.log("\nStep109 — headroom of the best posture (value / declared target):");
      for (const [name, run] of best.runs) {
        const cells = run.final.rows
          .map((row) => `${row.id} ${(row.value / row.goal).toFixed(2)}`)
          .join(" · ");
        console.log(`  ${name.padEnd(7)} ${cells}`);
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
