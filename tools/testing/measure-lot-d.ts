/**
 * Lot D measurement bench (read-only).
 *
 * Plays the shipped board with the repository's own player (`playGame`) to the
 * Age-1 gate, then reads three facts the owner decision needs:
 *
 *   1. LAND — how many cells are still free at the gate, and how many of them
 *      can hold a workplace (road-adjacent). Sprawl is a land question.
 *   2. THE LADDER — what +1 bed costs as a new house vs a level-2 upgrade, in
 *      materials and in ticks of the colony's own income at the gate.
 *   3. WINTER — the conservation bill of the 15 lean ticks at the three rates
 *      this feature has known: 3% (no surcharge), 4% (+1, the Step154 trial)
 *      and 5% (+2, shipped). Plus the real winter run from the same state.
 *
 * Nothing here is reimplemented: the state comes from `playGame`, the prices
 * from `buildingMaterialCost` / `residenceLevelDefinition`, the spoilage from
 * `spoilFood` (the tick's own law), and the real winter from `stepTicks`.
 * No file under `src/` is touched.
 */
import {
  BUILDING_DEFINITIONS,
  buildingMaterialCost,
  residenceLevelDefinition,
  type BuildingType,
} from "@/content/buildings.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { FOOD_SPOILAGE_RATE_PER_TICK } from "@/content/conservation.js";
import { cellKey } from "@/domain/shared/cells.js";
import { allRoadCells } from "@/domain/road/road.js";
import { housingCapacity } from "@/domain/population/population.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { isLeanSeason } from "@/domain/season/season.js";
import { emptyTickFlows, stepTicks } from "@/domain/simulation/tick.js";
import type { GameState } from "@/domain/simulation/state.js";
import { leanSeasonSpoilageRate, spoilFood } from "@/domain/storage/spoilage.js";
import {
  playGame,
  BEST_MEASURED_TUNING,
  SHIPPED_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "../../tests/selfplay.governor.js";

const GATE_SEARCH_TICKS = 120;
/** First lean tick (seasons are 15 ticks: 0-14 spring, ... 45-59 winter). */
const WINTER_FIRST_TICK = 45;
const WINTER_TICKS = 15;

interface GateRun {
  label: string;
  policy: ResidenceUpgradePolicy;
  reachedGate: boolean;
  tick: number;
  population: number;
  housing: number;
  buildings: number;
  mix: Record<string, number>;
  levels: number[];
  resources: GameState["resources"];
  techs: string[];
}

function gateRun(
  label: string,
  policy: ResidenceUpgradePolicy,
  tuning: GovernorTuning,
): { gate?: GameState; run: GateRun } {
  const gate: { state?: GameState } = {};
  const result = playGame({
    stopEarly: false,
    housingCap: 24,
    growthCap: 24,
    config: SHIPPED_WORLD_CONFIG,
    tickBudget: GATE_SEARCH_TICKS,
    tuning,
    residencePolicy: policy,
    onTick: (state) => {
      if (!gate.state && canAdvanceAge(state)) gate.state = structuredClone(state);
    },
  });
  const state = gate.state ?? result.state;
  const mix: Record<string, number> = {};
  for (const building of Object.values(state.buildings)) {
    mix[building.type] = (mix[building.type] ?? 0) + 1;
  }
  const levels = Object.values(state.buildings)
    .filter((building) => building.type === "residence")
    .map((building) => building.level)
    .sort((a, b) => a - b);
  return {
    gate: gate.state,
    run: {
      label,
      policy,
      reachedGate: Boolean(gate.state),
      tick: state.tick,
      population: state.population,
      housing: housingCapacity(state),
      buildings: Object.keys(state.buildings).length,
      mix,
      levels,
      resources: { ...state.resources },
      techs: [...state.researchedTechs].sort(),
    },
  };
}

/** Cells a building could still be placed on (placement's own refusals). */
function landAt(state: GameState): {
  board: number;
  blocked: number;
  deposits: number;
  occupied: number;
  roads: number;
  free: number;
  freeAdjacentToRoad: number;
} {
  const roads = allRoadCells(state.roads);
  const occupied = new Set(roads);
  for (const building of Object.values(state.buildings)) {
    occupied.add(cellKey(building.x, building.y));
  }
  const deposits = new Set<string>([
    ...Object.keys(state.woodDeposits),
    ...Object.keys(state.stoneDeposits),
    ...Object.keys(state.foodDeposits),
  ]);
  let blocked = 0;
  let free = 0;
  let freeAdjacentToRoad = 0;
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key]) {
        blocked += 1;
        continue;
      }
      if (occupied.has(key) || deposits.has(key)) continue;
      free += 1;
      const nextToRoad =
        roads.has(cellKey(x + 1, y)) ||
        roads.has(cellKey(x - 1, y)) ||
        roads.has(cellKey(x, y + 1)) ||
        roads.has(cellKey(x, y - 1));
      if (nextToRoad) freeAdjacentToRoad += 1;
    }
  }
  return {
    board: state.world.width * state.world.height,
    blocked,
    deposits: deposits.size,
    occupied: occupied.size,
    roads: roads.size,
    free,
    freeAdjacentToRoad,
  };
}

/** What one tick of the colony's own income pays, measured on a clone. */
function incomeAt(state: GameState): { wood: number; stone: number } {
  const clone = structuredClone(state);
  const stoneBefore = clone.resources.stone;
  const flows = emptyTickFlows();
  stepTicks(clone, 1, flows);
  return { wood: flows.woodProduced, stone: clone.resources.stone - stoneBefore };
}

interface WinterVariant {
  label: string;
  rate: number;
  end: number;
  lost: number;
  perCentOfStock: number;
}

/** The conservation law alone, on a fixed stock, for the 15 lean ticks. */
function conservationWinter(
  label: string,
  rate: number,
  start: number,
  carry: number,
): WinterVariant {
  let stock = start;
  let pending = carry;
  let lost = 0;
  for (let i = 0; i < WINTER_TICKS; i++) {
    const result = spoilFood(stock, pending, rate);
    stock -= result.spoiled;
    pending = result.carry;
    lost += result.spoiled;
  }
  return {
    label,
    rate,
    end: stock,
    lost,
    perCentOfStock: Math.round((lost / start) * 1000) / 10,
  };
}

/** The stock needed to finish the winter with `target` left at a given rate. */
function stockNeeded(target: number, rate: number, carry: number): number {
  for (let start = target; start < 1000; start++) {
    let stock = start;
    let pending = carry;
    for (let i = 0; i < WINTER_TICKS; i++) {
      const result = spoilFood(stock, pending, rate);
      stock -= result.spoiled;
      pending = result.carry;
    }
    if (stock >= target) return start;
  }
  throw new Error("no stock reaches the target");
}

/** Real winter: tick the gate state through autumn to t45, then 15 lean ticks. */
function realWinter(state: GameState): {
  perTick: Array<{ produced: number; consumed: number }>;
  startTick: number;
  endTick: number;
  startFood: number;
  endFood: number;
  minFood: number;
  startPopulation: number;
  endPopulation: number;
  minPopulation: number;
  produced: number;
  consumed: number;
  spoiled: number;
  wasted: number;
  farmsAtStart: number;
} {
  const clone = structuredClone(state);
  const flows = emptyTickFlows();
  // Stop at the tick BEFORE the first lean tick: stepTicks(1) executes the
  // next tick, and tick 45 is already winter.
  while (clone.tick < WINTER_FIRST_TICK - 1) stepTicks(clone, 1);
  const startFood = clone.resources.food;
  const startPopulation = clone.population;
  const farmsAtStart = Object.values(clone.buildings).filter(
    (building) => building.type === "farm" && building.active,
  ).length;
  let minFood = startFood;
  let minPopulation = startPopulation;
  let produced = 0;
  let consumed = 0;
  let spoiled = 0;
  let wasted = 0;
  const perTick: Array<{ produced: number; consumed: number }> = [];
  for (let i = 0; i < WINTER_TICKS; i++) {
    if (!isLeanSeason(clone.tick + 1)) throw new Error("the winter run left the lean season");
    stepTicks(clone, 1, flows);
    perTick.push({ produced: flows.foodProduced, consumed: flows.foodConsumed });
    produced += flows.foodProduced;
    consumed += flows.foodConsumed;
    spoiled += flows.foodSpoiled;
    wasted += flows.foodWasted;
    minFood = Math.min(minFood, clone.resources.food);
    minPopulation = Math.min(minPopulation, clone.population);
  }
  return {
    perTick,
    startTick: WINTER_FIRST_TICK,
    endTick: clone.tick,
    startFood,
    endFood: clone.resources.food,
    minFood,
    startPopulation,
    endPopulation: clone.population,
    minPopulation,
    produced,
    consumed,
    spoiled,
    wasted,
    farmsAtStart,
  };
}

/**
 * The same measured winter harvest, at another spoilage rate. The tick's order
 * is production -> conservation -> consumption. The harvest is held at what
 * the 5% run measured, so this is an UPPER bound on the saving of a milder
 * winter: a fuller granary parks more farms, and those extra parked farms do
 * not appear here.
 */
function harvestWinter(
  start: number,
  carry: number,
  perTick: Array<{ produced: number; consumed: number }>,
  rate: number,
): { end: number; lost: number } {
  let stock = start;
  let pending = carry;
  let lost = 0;
  for (const tick of perTick) {
    stock += tick.produced;
    const result = spoilFood(stock, pending, rate);
    stock -= result.spoiled;
    pending = result.carry;
    lost += result.spoiled;
    stock = Math.max(0, stock - tick.consumed);
  }
  return { end: stock, lost };
}

export interface LotDReport {
  gate: GateRun;
  gateControl: GateRun;
  gateWithLadder: GateRun;
  naiveLadder: GateRun;
  land: ReturnType<typeof landAt>;
  income: { wood: number; stone: number };
  house: {
    materials: { wood: number; planks: number; stone: number };
    slot: number;
    cells: number;
    affordable: number;
    ticksOfIncome: number | null;
  };
  level2: {
    materials: { wood: number; planks: number; stone: number };
    slot: number;
    cells: number;
    affordable: number;
    ticksOfIncome: number | null;
    housesThatCouldUpgrade: number;
  };
  winter: {
    startFood: number;
    carry: number;
    variants: WinterVariant[];
    sameStorehouse: { baseEnd: number; underShipped: number; extraFood: number };
  };
  realWinter: ReturnType<typeof realWinter>;
  harvestVariants: WinterVariant[];
}

export function measureLotD(): LotDReport {
  const never = gateRun("shipped order, no ladder", "never", SHIPPED_TUNING);
  const control = gateRun("food-first order, no ladder", "never", BEST_MEASURED_TUNING);
  const ladder = gateRun("food-first order, ladder first", "prefer", BEST_MEASURED_TUNING);
  const naive = gateRun("shipped order, ladder first", "prefer", SHIPPED_TUNING);
  const state = never.gate;
  if (!state) throw new Error("the shipped player never opened the gate");
  const land = landAt(state);
  const income = incomeAt(state);

  const housePrice = buildingMaterialCost("residence", state.age);
  const houseDefinition = BUILDING_DEFINITIONS.residence as (typeof BUILDING_DEFINITIONS)["residence"];
  const houseSlot = residenceLevelDefinition(1)?.housing ?? houseDefinition.housingCapacity;
  const level2 = residenceLevelDefinition(2);
  if (!level2) throw new Error("the residence ladder has no level 2");

  // A house is paid in one material at this age; the L2 rung in stone, always.
  const houseMaterial = housePrice.planks > 0 ? state.resources.planks : state.resources.wood;
  const houseCost = housePrice.planks > 0 ? housePrice.planks : housePrice.wood;
  const houseAffordable = Math.floor(houseMaterial / houseCost);
  const level2Affordable = Math.floor(state.resources.stone / level2.stoneCost);
  const housesAtLevel1 = Object.values(state.buildings).filter(
    (building) => building.type === "residence" && building.level === 1,
  ).length;

  const shifted = structuredClone(state);
  while (shifted.tick < WINTER_FIRST_TICK - 1) stepTicks(shifted, 1);
  const winterStartFood = shifted.resources.food;
  const winterCarry = shifted.foodSpoilCarry;

  const variants: [WinterVariant, WinterVariant, WinterVariant] = [
    conservationWinter("no surcharge (3%)", FOOD_SPOILAGE_RATE_PER_TICK, winterStartFood, winterCarry),
    conservationWinter(
      "+1 point (4%, Step154 trial)",
      FOOD_SPOILAGE_RATE_PER_TICK + 0.01,
      winterStartFood,
      winterCarry,
    ),
    conservationWinter(
      "+2 points (5%, shipped)",
      leanSeasonSpoilageRate(),
      winterStartFood,
      winterCarry,
    ),
  ];
  const baseEnd = variants[0].end;
  const shipped = variants[2];

  const winterRun = realWinter(state);
  const harvestVariants: WinterVariant[] = [
    { label: "no surcharge (3%)", rate: FOOD_SPOILAGE_RATE_PER_TICK },
    { label: "+1 point (4%)", rate: FOOD_SPOILAGE_RATE_PER_TICK + 0.01 },
    { label: "+2 points (5%, shipped)", rate: leanSeasonSpoilageRate() },
  ].map(({ label, rate }) => {
    const run = harvestWinter(winterStartFood, winterCarry, winterRun.perTick, rate);
    return {
      label,
      rate,
      end: run.end,
      lost: run.lost,
      perCentOfStock: Math.round((run.lost / winterStartFood) * 1000) / 10,
    };
  });

  return {
    gate: never.run,
    gateControl: control.run,
    gateWithLadder: ladder.run,
    naiveLadder: naive.run,
    land,
    income,
    house: {
      materials: { wood: housePrice.wood, planks: housePrice.planks, stone: 0 },
      slot: houseSlot,
      cells: 1,
      affordable: houseAffordable,
      ticksOfIncome:
        income.wood > 0 ? Math.round((houseCost / income.wood) * 10) / 10 : null,
    },
    level2: {
      materials: { wood: 0, planks: 0, stone: level2.stoneCost },
      slot: level2.housing - houseSlot,
      cells: 0,
      affordable: level2Affordable,
      ticksOfIncome:
        income.stone > 0 ? Math.round((level2.stoneCost / income.stone) * 10) / 10 : null,
      housesThatCouldUpgrade: housesAtLevel1,
    },
    winter: {
      startFood: winterStartFood,
      carry: winterCarry,
      variants,
      sameStorehouse: {
        baseEnd,
        underShipped: shipped.end,
        extraFood: stockNeeded(baseEnd, leanSeasonSpoilageRate(), winterCarry) - winterStartFood,
      },
    },
    realWinter: winterRun,
    harvestVariants,
  };
}

function describe(type: BuildingType): string {
  return BUILDING_DEFINITIONS[type]?.displayName ?? type;
}

/** "4x1 + 8x2" — houses by level, so the ladder line names its own houses. */
function levelsLine(levels: number[]): string {
  const counts = new Map<number, number>();
  for (const level of levels) counts.set(level, (counts.get(level) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([level, count]) => `${count}x${level}`)
    .join(" + ");
}

export function printReport(report: LotDReport): void {
  const { gate, gateControl, gateWithLadder, naiveLadder, land, income, house, level2, winter, realWinter, harvestVariants } =
    report;
  console.log(`lot D — Age-1 gate at t${gate.tick} (shipped player, ${SHIPPED_WORLD_CONFIG.seed})`);
  console.log(
    `  colony ${gate.population}/${gate.housing} beds · ${gate.buildings} buildings · ` +
      Object.entries(gate.mix)
        .map(([type, count]) => `${count} ${describe(type as BuildingType)}`)
        .join(", "),
  );
  console.log(
    `  stock wood ${gate.resources.wood} · stone ${gate.resources.stone} · planks ${gate.resources.planks} · ` +
      `food ${gate.resources.food} · water ${gate.resources.water}`,
  );
  console.log(
    `  land ${land.free} free cells of ${land.board} (${land.blocked} blocked, ${land.deposits} deposit, ` +
      `${land.occupied} occupied) · ${land.freeAdjacentToRoad} free cells adjacent to a road (${land.roads} road cells)`,
  );
  console.log("");
  console.log("  house ladder, per +1 bed");
  console.log(
    `    new house  ${house.materials.planks > 0 ? `${house.materials.planks} planks` : `${house.materials.wood} wood`} · ` +
      `${house.cells} cell · ${house.slot} bed · affordable now ${house.affordable} · ` +
      `${house.ticksOfIncome ?? "n/a"} ticks of wood income (${income.wood}/tick)`,
  );
  console.log(
    `    level 2    ${level2.materials.stone} stone · ${level2.cells} cell · +${level2.slot} bed · ` +
      `affordable now ${level2.affordable} · ${level2.ticksOfIncome ?? "n/a"} ticks of stone income ` +
      `(${income.stone}/tick) · ${level2.housesThatCouldUpgrade} level-1 houses to upgrade`,
  );
  console.log("");
  console.log("  the same gate, four players");
  for (const run of [gate, gateControl, gateWithLadder, naiveLadder]) {
    console.log(
      `    ${run.label.padEnd(30)} ${run.reachedGate ? `gate t${run.tick}` : `NO GATE at t${run.tick}`} · ` +
        `${run.population}/${run.housing} beds · ${run.buildings} buildings · houses ${levelsLine(run.levels) || "none"} · ` +
        `food ${run.resources.food} wood ${run.resources.wood} stone ${run.resources.stone}`,
    );
  }
  console.log("");
  console.log(
    `  winter, 15 lean ticks (t${WINTER_FIRST_TICK}-${WINTER_FIRST_TICK + WINTER_TICKS - 1}, ` +
      `stock ${winter.startFood} at t${WINTER_FIRST_TICK - 1})`,
  );
  for (const variant of winter.variants) {
    console.log(
      `    ${variant.label.padEnd(32)} end ${String(variant.end).padStart(3)} · lost ${String(variant.lost).padStart(3)} ` +
        `(${variant.perCentOfStock}% of the stock)`,
    );
  }
  console.log(
    `    to finish with the no-surcharge stock (${winter.sameStorehouse.baseEnd}) under 5%: ` +
      `enter with ${winter.startFood + winter.sameStorehouse.extraFood} instead of ${winter.startFood} ` +
      `(+${winter.sameStorehouse.extraFood} food)`,
  );
  console.log(
    `    real winter: food ${realWinter.startFood} -> ${realWinter.endFood} (min ${realWinter.minFood}) · ` +
      `pop ${realWinter.startPopulation} -> ${realWinter.endPopulation} (min ${realWinter.minPopulation}) · ` +
      `produced ${realWinter.produced} · eaten ${realWinter.consumed} · spoiled ${realWinter.spoiled}`,
  );
  console.log("    same measured harvest (production held at the 5% run, upper bound):");
  for (const variant of harvestVariants) {
    console.log(
      `      ${variant.label.padEnd(30)} lost ${String(variant.lost).padStart(3)} (${variant.perCentOfStock}%) · food ends ${variant.end}`,
    );
  }
}

export function run(argv: string[]): number {
  const report = measureLotD();
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  return 0;
}
