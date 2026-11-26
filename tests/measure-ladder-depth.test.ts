import { describe, expect, it } from "vitest";
import type { WorldConfig } from "@/domain/world/world.js";
import {
  playGame,
  SELFPLAY_CONFIG,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";
import { scoreGame, type GameScore } from "./selfplay.objectives.js";
import type { GameState } from "@/domain/simulation/state.js";
import { validateResidenceUpgrade } from "@/domain/building/residence.js";
import { housingCapacity } from "@/domain/population/population.js";
import { isActive } from "@/domain/building/building.js";

/**
 * Step111 bench (opt-in): the ladder mark's open question.
 *
 * Step110 replaced the population row with "beds in houses at the last rung"
 * and then measured **0** on all 25 postures and all three maps. The cause was
 * in the harness, not in the game: `upgradeCheapestResidence` sorts the lowest
 * house first, so the stone is spread and the colony finishes at 37-39 slots,
 * every one of them level 2. A mark nobody can fill says nothing about which
 * player is better, so before any rule moves, this bench asks the narrow
 * question: **is the top rung reachable at all by playing well?**
 *
 * The only difference between the two columns is the order the stone is spent
 * in — `prefer` (breadth: lowest house first) against `depth` (height: tallest
 * first). Same seed, same maps, same governor switching, same 2 400 ticks.
 *
 *   MEASURE_DEPTH=1 node node_modules/vitest/vitest.mjs run tests/measure-ladder-depth.test.ts
 *
 * Nothing here is a game rule: both orders are harness player policies, the
 * shipped governor stays `never`, and no price, target or weight moves.
 */
const ENABLED = import.meta.env.MEASURE_DEPTH === "1";
const TICKS = 2400;

/**
 * The Step110 top three, unchanged — the tuning half of the posture is not what
 * this bench varies, so it carries the best players it already found.
 */
const TUNINGS: { label: string; tuning: GovernorTuning }[] = [
  {
    label: "ws:shipped get:managed order:foodFirst",
    tuning: { workshops: "shipped", getters: "managed", advance: "opportunist", ordering: "foodFirst" },
  },
  {
    label: "ws:managed get:managed order:shipped",
    tuning: { workshops: "managed", getters: "managed", advance: "opportunist", ordering: "shipped" },
  },
  {
    label: "ws:shipped get:shipped order:foodFirst",
    tuning: { workshops: "shipped", getters: "shipped", advance: "opportunist", ordering: "foodFirst" },
  },
];

const POLICIES: ResidenceUpgradePolicy[] = ["prefer", "depth"];

/**
 * The Step107 three maps (same size, different seeds and corners), with ONE
 * change: the stone. The self-play map seeds a single 60-unit deposit, which
 * pays for fourteen rungs and then strands the ladder — measured on the first
 * run of this bench, every row ended at **stone 0** with 9 346 idle coins, so
 * the top rung could not be bought by anyone and the trial was answering a
 * map-defect question instead of a game one (the same finding Step106 recorded).
 * These maps therefore carry the shipped map's stone, so the ladder is limited
 * by play, not by a deposit the harness forgot. Step112 doubled the shipped
 * piles to 240 each: the three maps moved with them (720 total), which is the
 * whole point of a bench that claims to measure the game the player gets.
 */
const MAPS: { name: string; config: WorldConfig }[] = [
  {
    name: "base",
    config: {
      ...SELFPLAY_CONFIG,
      stoneDeposits: [
        { x: 10, y: 10, amount: 240 },
        { x: 3, y: 12, amount: 240 },
        { x: 13, y: 4, amount: 240 },
      ],
    },
  },
  {
    name: "mirror",
    config: {
      ...SELFPLAY_CONFIG,
      seed: "selfplay-mirror",
      woodDeposits: [{ x: 10, y: 5, amount: 60 }],
      stoneDeposits: [
        { x: 5, y: 10, amount: 240 },
        { x: 12, y: 12, amount: 240 },
        { x: 2, y: 4, amount: 240 },
      ],
    },
  },
  {
    name: "far",
    config: {
      ...SELFPLAY_CONFIG,
      seed: "selfplay-far",
      woodDeposits: [{ x: 3, y: 3, amount: 60 }],
      stoneDeposits: [
        { x: 12, y: 12, amount: 240 },
        { x: 11, y: 3, amount: 240 },
        { x: 4, y: 9, amount: 240 },
      ],
    },
  },
];

interface Run {
  score: GameScore;
  state: GameState;
  /**
   * Why the rung was not bought, counted only over the ticks where the housing
   * group actually fires (every slot taken): the reason the closest house gives,
   * so "tools" and "stone" cannot be confused with "nobody ever asked".
   */
  doors: Map<string, number>;
}

/**
 * The door the ladder is standing at: the reason `validateResidenceUpgrade`
 * gives for the highest house (the one `depth` would raise), or `ok` when some
 * house could be bought this tick.
 */
function blockingDoor(state: GameState): string {
  const houses = Object.values(state.buildings)
    .filter((b) => b.type === "residence" && isActive(b))
    .sort((a, b) => b.level - a.level);
  for (const house of houses) {
    const verdict = validateResidenceUpgrade(state, house.id);
    if (verdict.ok) return "ok";
    if (verdict.reason === "alreadyMaxLevel") continue;
    return verdict.reason;
  }
  return "noHouse";
}

/** Beds per level, e.g. `{1: 0, 2: 34, 3: 3}` — the ladder as a histogram. */
function housesByLevel(state: GameState): Map<number, number> {
  const beds = new Map<number, number>();
  for (const b of Object.values(state.buildings)) {
    if (b.type !== "residence" || b.constructionTicksLeft > 0) continue;
    beds.set(b.level, (beds.get(b.level) ?? 0) + b.level);
  }
  return beds;
}

function histogram(state: GameState): string {
  const beds = housesByLevel(state);
  return [1, 2, 3]
    .map((level) => `L${level} ${beds.get(level) ?? 0}`)
    .join(" · ");
}

describe.skipIf(!ENABLED)("ladder depth (Step111, opt-in)", () => {
  it(
    "asks whether the last rung is reachable when one house is hoisted at a time",
    () => {
      expect(TUNINGS).toHaveLength(3);
      expect(POLICIES).toHaveLength(2);
      expect(MAPS).toHaveLength(3);

      const rows: { label: string; runs: Map<string, Run>; mean: number }[] = [];
      for (const { label, tuning } of TUNINGS) {
        for (const policy of POLICIES) {
          const runs = new Map<string, Run>();
          for (const map of MAPS) {
            const doors = new Map<string, number>();
            const { state } = playGame(
              -1,
              false,
              24,
              24,
              false,
              (s) => {
                if (s.population < housingCapacity(s)) return;
                const door = blockingDoor(s);
                doors.set(door, (doors.get(door) ?? 0) + 1);
              },
              map.config,
              TICKS,
              1,
              4,
              "conditional-wood",
              undefined,
              policy,
              tuning,
            );
            runs.set(map.name, { score: scoreGame(state), state, doors });
          }
          const mean =
            [...runs.values()].reduce((sum, run) => sum + run.score.total, 0) / runs.size;
          rows.push({ label: `houses:${policy} ${label}`, runs, mean });
          const perMap = [...runs.entries()]
            .map(([name, run]) => {
              const ladder = run.score.rows.find((r) => r.id === "ladder");
              return `${name} ${run.score.total.toFixed(3)} (rung ${ladder?.value ?? 0})`;
            })
            .join(" · ");
          console.log(`  ${`houses:${policy} ${label}`.padEnd(48)} mean ${mean.toFixed(3)}  ${perMap}`);
        }
      }

      console.log(`\nThe ladder at the horizon (${TICKS} ticks), base map:`);
      for (const row of rows) {
        const run = row.runs.get("base");
        if (!run) continue;
        const ladder = run.score.rows.find((r) => r.id === "ladder");
        const goal = ladder?.goal ?? 0;
        const tools = run.score.rows.find((r) => r.id === "tools")?.value ?? 0;
        console.log(
          `  ${row.label.padEnd(48)} rung ${String(ladder?.value ?? 0).padStart(2)}/${goal}` +
            `  slots ${histogram(run.state)}  tools ${tools}  pop ${run.score.population}` +
            `  age ${run.score.age}  stone ${run.state.resources.stone}` +
            `  money ${run.state.resources.money}`,
        );
      }

      console.log("\nWhy the rung was not bought (ticks with every slot taken, base map):");
      for (const row of rows) {
        const doors = row.runs.get("base")?.doors;
        if (!doors) continue;
        const total = [...doors.values()].reduce((sum, n) => sum + n, 0);
        const parts = [...doors.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([door, n]) => `${door} ${n}`)
          .join(" · ");
        console.log(`  ${row.label.padEnd(48)} ${total} ticks: ${parts}`);
      }

      const ranked = [...rows].sort((a, b) => b.mean - a.mean);
      console.log(`\nRanking (mean over ${MAPS.length} maps):`);
      ranked.forEach((row, i) => {
        console.log(`  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}  ${row.label}`);
      });

      // The finding this bench exists for, printed as one line: if no run fills
      // the rung, the row is out of reach whatever the player does and the
      // answer is a game rule, not a posture. If some do, the row is winnable
      // and the question becomes what it costs.
      const withRung = rows.filter((row) =>
        [...row.runs.values()].some(
          (run) => (run.score.rows.find((r) => r.id === "ladder")?.value ?? 0) > 0,
        ),
      );
      const reachable = [...rows.flatMap((row) => [...row.runs.entries()])].filter(
        ([, run]) => {
          const ladder = run.score.rows.find((r) => r.id === "ladder");
          return ladder !== undefined && ladder.value >= ladder.goal;
        },
      );
      console.log(
        `\nReachability: ${withRung.length} of ${rows.length} postures put at least one house on the top rung;` +
          ` ${reachable.length} of ${rows.length * MAPS.length} runs fill the goal.`,
      );

      // Sanity only: the trial played, and no colony starved — a map where the
      // governor starves is a broken trial, not a finding about the ladder.
      for (const row of rows) {
        expect(row.runs.size).toBe(MAPS.length);
        for (const [name, run] of row.runs) {
          expect(run.score.total, `${row.label} on ${name}`).toBeGreaterThan(0);
          expect(run.score.population, `${row.label} starved on ${name}`).toBeGreaterThan(0);
        }
      }
    },
    600000,
  );

  it(
    "separates « out of reach » from « unaffordable at 360 stone »",
    () => {
      // The first trial's answer: on every tick where the housing group fires,
      // the closest house is blocked by STONE, not by the order it is raised in.
      // So the next question is the cheap one — if stone were not the wall, would
      // the rung be reachable? The base map is replayed at 360 (the Step111
      // shipped figure), 720 (the Step112 shipped figure) and 900 stone with
      // both orders. A probe, not a proposal: nothing in `src/` reads this.
      const levels = [360, 720, 900];
      const top = TUNINGS[0];
      if (!top) throw new Error("no tuning");
      expect(levels).toHaveLength(3);

      for (const amount of levels) {
        const stone = Math.ceil(amount / 3);
        const config: WorldConfig = {
          ...SELFPLAY_CONFIG,
          stoneDeposits: [
            { x: 10, y: 10, amount: stone },
            { x: 3, y: 12, amount: stone },
            { x: 13, y: 4, amount: stone },
          ],
        };
        for (const policy of POLICIES) {
          let firstRung = -1;
          const { state } = playGame(
            -1,
            false,
            24,
            24,
            false,
            (s) => {
              if (firstRung >= 0) return;
              const beds = housesByLevel(s).get(3) ?? 0;
              if (beds > 0) firstRung = s.tick;
            },
            config,
            TICKS,
            1,
            4,
            "conditional-wood",
            undefined,
            policy,
            top.tuning,
          );
          const score = scoreGame(state);
          const ladder = score.rows.find((r) => r.id === "ladder");
          console.log(
            `  stone ${String(amount).padStart(3)}  houses:${policy.padEnd(6)}` +
              ` mark ${score.total.toFixed(3)}  rung ${String(ladder?.value ?? 0).padStart(2)}/${ladder?.goal ?? 0}` +
              `  slots ${histogram(state)}  tools ${state.resources.tools}` +
              `  stone left ${state.resources.stone}  pop ${score.population}  age ${score.age}` +
              `  first rung ${firstRung < 0 ? "never" : `t${firstRung}`}`,
          );
        }
      }
    },
    600000,
  );
});
