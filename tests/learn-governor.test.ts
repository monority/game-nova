import { describe, expect, it } from "vitest";
import {
  playGame,
  SELFPLAY_CONFIG,
  SHIPPED_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";
import { formatScore, scoreGame, worstObjectives } from "./selfplay.objectives.js";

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
 * The posture space is small and finite on purpose (2 × 2 × 2 = 8, plus the
 * shipped player as a baseline): three decisions the shipped governor takes
 * once and can never revisit. Enumerating all of them is a complete search, so
 * there is no hill-climbing to tune and no randomness to seed. Bigger spaces
 * (build order, prices, priorities) are a different step, and they need the
 * owner's call, not a search.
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

interface Candidate {
  tuning: GovernorTuning;
  residence: ResidenceUpgradePolicy;
}

function candidateLabel(c: Candidate): string {
  return `ws:${c.tuning.workshops} get:${c.tuning.getters} houses:${c.residence}`;
}

/** Complete space of the postures the governor may try (age advance fixed). */
const CANDIDATES: Candidate[] = [];
for (const workshops of ["shipped", "managed"] as const) {
  for (const getters of ["shipped", "managed"] as const) {
    for (const residence of ["never", "prefer"] as const) {
      CANDIDATES.push({
        tuning: { workshops, getters, advance: "opportunist" },
        residence,
      });
    }
  }
}

interface Row {
  label: string;
  score: ReturnType<typeof scoreGame>;
  state: ReturnType<typeof playGame>["state"];
}

describe.skipIf(!ENABLED)("learn the governor (Step107, opt-in)", () => {
  it(
    "ranks the postures the shipped player never tries",
    () => {
      const rows: Row[] = [];
      const play = (label: string, tuning: GovernorTuning, residence: ResidenceUpgradePolicy): void => {
        const { state } = playGame(
          -1,
          false,
          24,
          24,
          false,
          undefined,
          SELFPLAY_CONFIG,
          TICKS,
          1,
          4,
          "conditional-wood",
          undefined,
          residence,
          tuning,
        );
        const score = scoreGame(state);
        rows.push({ label, score, state });
        console.log(`${label.padEnd(44)} ${formatScore(score)}`);
      };

      // The shipped player, to the letter: this is the baseline every posture
      // is compared with, and it must stay the reference even when it loses.
      play("baseline · ws:shipped get:shipped houses:never", SHIPPED_TUNING, "never");
      for (const candidate of CANDIDATES) {
        play(candidateLabel(candidate), candidate.tuning, candidate.residence);
      }

      const ranked = [...rows].sort((a, b) => b.score.total - a.score.total);
      console.log("\nStep107 leaderboard (2 400 ticks, 16x16 seed \"selfplay\"):");
      ranked.forEach((row, i) => {
        const slots = row.score.rows.find((r) => r.id === "home")?.value ?? 0;
        const tools = row.score.rows.find((r) => r.id === "tools")?.value ?? 0;
        const industry = row.score.rows.find((r) => r.id === "industry")?.value ?? 0;
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.score.total.toFixed(3)}  ${row.label}` +
            `  (pop ${row.score.population}, age ${row.score.age}, slots ${slots}, tools ${tools}, industry ${industry})`,
        );
      });
      const best = ranked[0];
      if (!best) throw new Error("no run");
      console.log("\nBest posture:");
      console.log("  " + best.label);
      console.log(
        "  worst objectives: " +
          worstObjectives(best.score)
            .map((r) => `${r.id} −${r.lost.toFixed(3)} (${r.value.toFixed(1)}/${r.goal})`)
            .join(", "),
      );

      // Sanity only: the mark is a 0..1 sum over declared objectives. Whether
      // the best posture beats the baseline is the report's finding, not an
      // assertion — a bench that fails when it learns nothing new is useless.
      for (const row of rows) {
        expect(row.score.total).toBeGreaterThan(0);
        expect(row.score.total).toBeLessThanOrEqual(1);
      }
    },
    600000,
  );
});
