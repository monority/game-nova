import { expect, it } from "vitest";
import { playGame, type ResidenceUpgradePolicy } from "./selfplay.governor.js";
import type { GameState } from "@/domain/simulation/state.js";
import type { WorldConfig } from "@/domain/world/world.js";

/**
 * Step106 bench (opt-in): what is the residence ladder worth to a player who
 * uses it? Same seed, same map, same governor doctrine — the only difference
 * is whether the scripted player may raise a house instead of sprawling.
 *
 *   MEASURE_LADDER=1 node node_modules/vitest/vitest.mjs run tests/measure-residence-ladder.test.ts
 *
 * The map is the self-play one, except for the stone: the harness map seeds a
 * single 60-unit deposit, which pays for fifteen rungs and then strands the
 * ladder, so the bench uses the SHIPPED map's total (three deposits, 360) to
 * answer the game's question rather than the fixture's.
 */
const ENABLED = import.meta.env.MEASURE_LADDER === "1";

const BENCH_CONFIG: WorldConfig = {
  seed: "selfplay",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 5, y: 5, amount: 60 }],
  stoneDeposits: [
    { x: 10, y: 10, amount: 120 },
    { x: 3, y: 12, amount: 120 },
    { x: 13, y: 4, amount: 120 },
  ],
};

const TICKS = 1500;

interface Snapshot {
  label: string;
  tick: number;
  pop: number;
  houses: number;
  slots: number;
  levels: string;
  stoneLeft: number;
  planks: number;
  money: number;
  buildings: number;
  /** Ticks spent with every slot taken — the growth the housing pace cost. */
  fullTicks: number;
  age: number;
  techs: number;
}

function snapshot(state: GameState, label: string, fullTicks: number): Snapshot {
  const houses = Object.values(state.buildings).filter((b) => b.type === "residence");
  const byLevel = [1, 2, 3].map((level) => houses.filter((h) => h.level === level).length);
  return {
    label,
    tick: state.tick,
    pop: state.population,
    houses: houses.length,
    slots: byLevel.reduce((sum, count, index) => sum + count * (index + 1), 0),
    levels: `L1 ${byLevel[0]} · L2 ${byLevel[1]} · L3 ${byLevel[2]}`,
    stoneLeft: Math.floor(state.resources.stone),
    planks: Math.floor(state.resources.planks),
    money: Math.floor(state.resources.money),
    buildings: Object.keys(state.buildings).length,
    fullTicks,
    age: state.age,
    techs: state.researchedTechs.length,
  };
}

function run(
  label: string,
  residencePolicy: ResidenceUpgradePolicy,
  housingCap: number,
  growthCap?: number,
): Snapshot {
  let fullTicks = 0;
  const { state } = playGame(
    -1,
    false,
    // The cap counts HOUSES, so the ladder is what lets a capped settlement
    // keep growing without a parcel: 14 houses hold 14 or 42 colonists.
    housingCap,
    growthCap,
    false,
    (s) => {
      const slots = Object.values(s.buildings)
        .filter((b) => b.type === "residence" && b.status === "operational")
        .reduce((sum, b) => sum + b.level, 0);
      if (s.population >= slots) fullTicks += 1;
    },
    BENCH_CONFIG,
    TICKS,
    1,
    4,
    "conditional-wood",
    undefined,
    residencePolicy,
  );
  return snapshot(state, label, fullTicks);
}

it.skipIf(!ENABLED)("mesure l'échelle des maisons dans le self-play", () => {
  const rows = [
    // The opening line: the governor stops adding houses at 14.
    run("ouverture · maisons nues", "never", 14),
    run("ouverture · échelle d'abord", "prefer", 14),
    // The growing line (the one the guards watch): cap 240 houses, growth 86.
    run("croissance · maisons nues", "never", 240, 86),
    run("croissance · échelle d'abord", "prefer", 240, 86),
    run("croissance · échelle en secours", "planksShort", 240, 86),
  ];
  const off = rows[0]!;
  const on = rows[1]!;
  const width = 18;
  const keys: Array<keyof Snapshot> = [
    "label",
    "pop",
    "houses",
    "slots",
    "levels",
    "stoneLeft",
    "planks",
    "money",
    "buildings",
    "fullTicks",
    "age",
    "techs",
  ];
  const header = keys.map((k) => String(k).padEnd(width)).join("");
  const table = rows
    .map((row) => keys.map((k) => String(row[k]).padEnd(width)).join(""))
    .join("\n");
  console.log("\n" + header + "\n" + table + "\n");
  console.log(JSON.stringify({ ladder: rows }, null, 2));

  // The bench exists to compare, not to pin a balance number: the only
  // assertion is that the two runs really differ, so a silent no-op fails.
  expect(on.levels).not.toBe(off.levels);
});
