import { expect, it } from "vitest";
import {
  manageMothballs,
  playGame,
  upgradeCheapestResidence,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { housingCapacity } from "@/domain/population/population.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import type { GameState } from "@/domain/simulation/state.js";
import type { WorldConfig } from "@/domain/world/world.js";

/**
 * Step106 bench (opt-in): what is the residence ladder worth to a player who
 * uses it? Same seed, same map, same governor doctrine — the only difference
 * is whether the scripted player may raise a house instead of sprawling.
 *
 *   MEASURE_LADDER=1 node node_modules/vitest/vitest.mjs run tests/measure-residence-ladder.test.ts
 *
 * The map is the self-play one, with one change: the stone. The harness map seeds
 * a single 60-unit deposit, which pays for fifteen rungs and then strands the
 * ladder, so the bench carries the shipped map's stone total (three deposits,
 * 360). The 24×24 shipped map itself is NOT used here: measured on it, the
 * governor's camps and quarry end up with no adjacent road (`isEligibleWorkplace`
 * false, 0 workers all run), so no wood is cut and every workshop starves — a
 * harness-placement finding, not a game one, and not what this bench measures.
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
  food: number;
  planks: number;
  money: number;
  buildings: number;
  /** Ticks spent with every slot taken — the growth the housing pace cost. */
  fullTicks: number;
  age: number;
  techs: number;
  tools: number;
  /** Workshops, and how many of them have a worker — tools only come from those. */
  shops: string;
  /** Tick at which the first level-3 house appeared (age-3 rows only). */
  firstL3: number;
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
    food: Math.floor(state.resources.food),
    planks: Math.floor(state.resources.planks),
    money: Math.floor(state.resources.money),
    buildings: Object.keys(state.buildings).length,
    fullTicks,
    age: state.age,
    techs: state.researchedTechs.length,
    tools: Math.floor(state.resources.tools),
    shops: (() => {
      const shops = Object.values(state.buildings).filter((b) => b.type === "workshop");
      return `${shops.filter((s) => s.staffed).length}/${shops.length}`;
    })(),
    firstL3: -1,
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

/**
 * The tools rung (6 stone + 2 tools, Age 3) is outside the plain lines: both
 * end in Age 2, so nothing ever asked whether a level-3 house is reachable at
 * all. This runner follows the Age-3 guard's directed tail — research the two
 * Age-2 technologies once the treasury allows, then advance — and then plays
 * the governor's rung rule for 600 ticks, reporting the tick the first level-3
 * house appears and what it cost.
 */
function runToAge3(
  label: string,
  residencePolicy: ResidenceUpgradePolicy,
  housingCap = 14,
  growthCap: number | undefined = 24,
): Snapshot {
  const { state } = playGame(
    -1, false, housingCap, growthCap, false, undefined, BENCH_CONFIG, TICKS, 1, 4,
    "conditional-wood", undefined, residencePolicy,
  );
  for (const techId of ["irrigation", "deepMining"]) {
    if (state.researchedTechs.includes(techId)) continue;
    for (let i = 0; i < 400 && state.resources.money < 160; i++) stepTicks(state, 1);
    applyCommand(state, { kind: "researchTech", techId });
  }
  if (canAdvanceAge(state)) applyCommand(state, { kind: "advanceAge" });

  let fullTicks = 0;
  let firstL3 = -1;
  for (let i = 0; i < 600; i++) {
    // The governor's own rest/wake policy, so the tail does not measure a camp
    // that nobody has re-checked since `playGame` returned...
    manageMothballs(state);
    // ...plus the action that rule cannot take: the food triage can REST the
    // wood chain but never wakes it, and the water band keeps the workshops
    // asleep for good once production equals consumption (Step085). A player who
    // wants to raise houses has to open the industry, so the tail does exactly
    // that, identically in both rows — otherwise it measures a colony nobody
    // could run rather than the price of a rung.
    for (const b of Object.values(state.buildings)) {
      const industrial = b.type === "lumberCamp" || b.type === "quarry" || b.type === "workshop";
      if (industrial && !b.active) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true });
      }
    }
    const full = state.population >= housingCapacity(state);
    if (full) {
      fullTicks += 1;
      if (residencePolicy !== "never") upgradeCheapestResidence(state);
    }
    if (firstL3 < 0 && Object.values(state.buildings).some((b) => b.type === "residence" && b.level === 3)) {
      firstL3 = state.tick;
      break;
    }
    stepTicks(state, 1);
  }
  return { ...snapshot(state, label, fullTicks), firstL3 };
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
    // The third rung: a directed Age-3 transition, then the same rule.
    runToAge3("âge 3 · maisons nues", "never"),
    runToAge3("âge 3 · échelle d'abord", "prefer"),
    // The same pair with the footprint HELD at 14 houses, which is the one
    // configuration where the ladder decides the age: the gate asks for 20
    // slots, so 14 bare houses can never reach Age 3 and 14 raised houses can.
    runToAge3("14 maisons · nues", "never", 14, 14),
    runToAge3("14 maisons · échelle", "prefer", 14, 14),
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
    "food",
    "planks",
    "money",
    "buildings",
    "fullTicks",
    "age",
    "techs",
    "tools",
    "shops",
    "firstL3",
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
}, 240000);
