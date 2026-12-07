/**
 * Why the Age-3 colony starves around t100–105 (read-only).
 *
 * The `ai-bilan` bench reported three deaths at t100, t101 and t105 for the two
 * competent postures, with food and water at zero. This bench opens the window
 * t70–130 and prints, tick by tick, what the tick itself moved: the engine's own
 * flow record (`TickFlows`) for harvest, meals, conservation loss and waste,
 * plus the readings the panel would show for the coming tick (farms and huts
 * that will work, the store, the tool bill, who rests).
 *
 * Nothing is reimplemented and nothing under `src/` moves. The only switch the
 * bench can throw is a COUNTERFACTUAL on the state it is already playing, so a
 * cause can be confirmed by removing it: the tool bill (`wearEnabled = false`)
 * and the growth ceiling (`housingCap` / `growthCap`).
 *
 * Usage: node tools/testing/ai-famine.mjs [--ticks N] [--from A] [--to B]
 *        [--variant base|no-wear|small-growth|both] [--pass best|layered|all]
 *        [--getters managed|stock] [--json]
 *
 * `--getters` (Step161) swaps the PLAYER's rule, not the game's: `stock` keeps
 * the wood chain awake while there is food in the granary, instead of resting
 * it on a per-tick production gap. It is the one measurement Step160 left open.
 */
import { ticksUntilToolBill, toolReserveTarget, wearActive } from "@/domain/building/tools.js";
import { foodPerFarm, foodProductionForTick, workingFarms } from "@/domain/production/production.js";
import { groundInReach, workingGatheringHuts } from "@/domain/production/gathering.js";
import { housingCapacity } from "@/domain/population/population.js";
import { isLeanSeason } from "@/domain/season/season.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { emptyTickFlows } from "@/domain/simulation/tick.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import type { GameState } from "@/domain/simulation/state.js";
import {
  BEST_MEASURED_TUNING,
  LAYERED_TUNING,
  playGame,
  type GovernorTuning,
} from "../../tests/selfplay.governor.js";

const DEFAULT_TICKS = 600;
const DEFAULT_FROM = 70;
const DEFAULT_TO = 130;

/**
 * The two causes the plan named, each as a state-level counterfactual. `base`
 * is the posture exactly as `ai-bilan` played it; the others remove one cause
 * at a time so the report can say which one the deaths needed.
 */
export type Variant = "base" | "no-wear" | "small-growth" | "both";

const VARIANTS: Record<Variant, { noWear: boolean; housingCap: number; growthCap: number }> = {
  base: { noWear: false, housingCap: 24, growthCap: 48 },
  "no-wear": { noWear: true, housingCap: 24, growthCap: 48 },
  // The cap counts HOUSES, not beds (`growth.ts`: `housing < capNow`), so 12
  // is a colony of at most 36 beds at the top rung — a genuinely smaller
  // settlement, which is the ablation the plan asks for.
  "small-growth": { noWear: false, housingCap: 12, growthCap: 12 },
  both: { noWear: true, housingCap: 12, growthCap: 12 },
};

/** One tick of the window: the flows the tick moved, then the next-tick readings. */
interface Row {
  tick: number;
  age: number;
  /** Population at the START of the tick (the number of mouths to feed). */
  needed: number;
  population: number;
  food: number;
  water: number;
  /** Exactly what the tick's phases moved (`TickFlows`). */
  produced: number;
  consumed: number;
  spoiled: number;
  wasted: number;
  /** The panel's reading for the COMING tick, on the staffing just chosen. */
  farms: number;
  farmYield: number;
  huts: number;
  ground: number;
  nextHarvest: number;
  capacity: number;
  /** The season of the COMING tick, like the other "next" readings on the row. */
  leanNext: boolean;
  /** The chain's own stocks: a tool stock at zero can be a sleeping shop or a woodless one. */
  wood: number;
  planks: number;
  /** Houses at the top rung: 2 tools to raise, then 1 tool per upkeep bill. */
  houses3: number;
  toolsMade: number;
  planksMade: number;
  woodMade: number;
  /** The hydric gauge: a stock at zero is a margin question, not a thirst one. */
  pressure: number;
  tools: number;
  bill: number;
  eta: number | null;
  wear: boolean;
  resting: number;
  restingFarms: number;
  restingWells: number;
  drop: Drop | null;
}

interface Drop {
  tick: number;
  from: number;
  to: number;
  /** What the tick offered and what it actually served. */
  needed: number;
  produced: number;
  consumed: number;
  spoiled: number;
  wasted: number;
  food: number;
  water: number;
  pressure: number;
  age: number;
}

interface AgeMark {
  age: number;
  tick: number;
}

interface Pass {
  label: string;
  variant: Variant;
  /** The player rule actually played (`managed` unless `--getters stock`). */
  getters: GovernorTuning["getters"];
  rows: Row[];
  drops: Drop[];
  ages: AgeMark[];
  minFood: number;
  minWater: number;
  zeroFoodTicks: number;
  zeroWaterTicks: number;
  finalTick: number;
  finalAge: number;
  finalPopulation: number;
  finalHousing: number;
}

/** Ground still lying on the four cells around a hut. */
function hutGround(state: GameState): number {
  let ground = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type === "gatheringHut") ground += groundInReach(state, building);
  }
  return ground;
}

function feedCounts(state: GameState, resting: Set<string>): { farms: number; wells: number } {
  let farms = 0;
  let wells = 0;
  for (const building of Object.values(state.buildings)) {
    if (!resting.has(building.id)) continue;
    if (building.type === "farm") farms += 1;
    if (building.type === "well") wells += 1;
  }
  return { farms, wells };
}

function playPass(
  label: string,
  tuning: GovernorTuning,
  variant: Variant,
  tickBudget: number,
  from: number,
  to: number,
): Pass {
  const knob = VARIANTS[variant];
  const flows = emptyTickFlows();
  const rows: Row[] = [];
  const drops: Drop[] = [];
  const ages: AgeMark[] = [];
  let popBefore = 0;
  let ageBefore = 1;
  let minFood = Number.POSITIVE_INFINITY;
  let minWater = Number.POSITIVE_INFINITY;
  let zeroFoodTicks = 0;
  let zeroWaterTicks = 0;

  const result = playGame({
    stopEarly: false,
    housingCap: knob.housingCap,
    growthCap: knob.growthCap,
    config: SHIPPED_WORLD_CONFIG,
    tickBudget,
    tuning,
    residencePolicy: "prefer",
    flows,
    onTick: (state) => {
      // Counterfactual only: the flag the game already reads, off from tick 1.
      if (knob.noWear) state.wearEnabled = false;

      if (state.age !== ageBefore) ages.push({ age: state.age, tick: state.tick });

      const drop: Drop | null =
        state.population < popBefore
          ? {
              tick: state.tick,
              from: popBefore,
              to: state.population,
              needed: popBefore,
              produced: flows.foodProduced,
              consumed: flows.foodConsumed,
              spoiled: flows.foodSpoiled,
              wasted: flows.foodWasted,
              food: Math.floor(state.resources.food),
              water: Math.floor(state.resources.water),
              pressure: state.waterPressure,
              age: state.age,
            }
          : null;
      if (drop) drops.push(drop);

      if (state.resources.food <= 0) zeroFoodTicks += 1;
      if (state.resources.water <= 0) zeroWaterTicks += 1;
      minFood = Math.min(minFood, state.resources.food);
      minWater = Math.min(minWater, state.resources.water);

      if (state.tick >= from && state.tick <= to) {
        const resting = new Set(Object.keys(state.restingWorkplaces));
        const feed = feedCounts(state, resting);
        rows.push({
          tick: state.tick,
          age: state.age,
          needed: popBefore,
          population: state.population,
          food: Math.floor(state.resources.food),
          water: Math.floor(state.resources.water),
          produced: flows.foodProduced,
          consumed: flows.foodConsumed,
          spoiled: flows.foodSpoiled,
          wasted: flows.foodWasted,
          farms: workingFarms(state, state.tick + 1),
          farmYield: foodPerFarm(state),
          huts: workingGatheringHuts(state),
          ground: hutGround(state),
          nextHarvest: foodProductionForTick(state, state.tick + 1),
          capacity: foodCapacity(state),
          leanNext: isLeanSeason(state.tick + 1),
          wood: Math.floor(state.resources.wood),
          planks: Math.floor(state.resources.planks),
          houses3: Object.values(state.buildings).filter(
            (b) => b.type === "residence" && b.level >= 3,
          ).length,
          toolsMade: flows.toolsProduced,
          planksMade: flows.planksProduced,
          woodMade: flows.woodProduced,
          pressure: state.waterPressure,
          tools: Math.floor(state.resources.tools),
          bill: toolReserveTarget(state),
          eta: ticksUntilToolBill(state),
          wear: wearActive(state),
          resting: resting.size,
          restingFarms: feed.farms,
          restingWells: feed.wells,
          drop,
        });
      }

      popBefore = state.population;
      ageBefore = state.age;
    },
  });

  return {
    label,
    variant,
    getters: tuning.getters,
    rows,
    drops,
    ages,
    minFood: Math.floor(minFood),
    minWater: Math.floor(minWater),
    zeroFoodTicks,
    zeroWaterTicks,
    finalTick: result.state.tick,
    finalAge: result.state.age,
    finalPopulation: result.state.population,
    finalHousing: housingCapacity(result.state),
  };
}

export interface FamineReport {
  passes: Pass[];
}

function passesFor(
  which: string,
  getters: GovernorTuning["getters"],
): { label: string; tuning: GovernorTuning }[] {
  const withGetters = (tuning: GovernorTuning) => ({ ...tuning, getters });
  const best = {
    label: "Meilleur joueur mesuré (BEST_MEASURED)",
    tuning: withGetters(BEST_MEASURED_TUNING),
  };
  const layered = { label: "Joueur par couches (LAYERED)", tuning: withGetters(LAYERED_TUNING) };
  if (which === "best") return [best];
  if (which === "layered") return [layered];
  return [best, layered];
}

export function measureFamine(
  tickBudget = DEFAULT_TICKS,
  from = DEFAULT_FROM,
  to = DEFAULT_TO,
  variant: Variant = "base",
  which = "best",
  getters: GovernorTuning["getters"] = "managed",
): FamineReport {
  return {
    passes: passesFor(which, getters).map((pass) =>
      playPass(pass.label, pass.tuning, variant, tickBudget, from, to),
    ),
  };
}

function pad(value: number | string, width: number): string {
  return String(value).padStart(width);
}

function dropText(drop: Drop): string {
  const unfed = Math.max(0, drop.needed - drop.consumed);
  return (
    `t${drop.tick} ${drop.from}->${drop.to} : ${drop.needed} bouches, ` +
    `${drop.consumed} nourries (${unfed} non), récolte ${drop.produced}, ` +
    `gâté ${drop.spoiled}, perdu ${drop.wasted}, food ${drop.food}, eau ${drop.water}`
  );
}

export function printReport(report: FamineReport): void {
  for (const pass of report.passes) {
    console.log(
      `${pass.label} — variante ${pass.variant} — getters ${pass.getters} — ${pass.finalTick} ticks`,
    );
    const ages = pass.ages.length
      ? pass.ages.map((mark) => `âge ${mark.age} à t${mark.tick}`).join(" · ")
      : "aucun changement d'âge";
    console.log(`  âges : ${ages}`);
    console.log(
      `  pertes (${pass.drops.length}) : ${
        pass.drops.length ? pass.drops.map(dropText).join(" | ") : "aucune"
      }`,
    );
    console.log(
      `  ticks à 0 food : ${pass.zeroFoodTicks} · à 0 eau : ${pass.zeroWaterTicks} · ` +
        `minimums food ${pass.minFood} / eau ${pass.minWater} · ` +
        `fin âge ${pass.finalAge}, pop ${pass.finalPopulation}/${pass.finalHousing}`,
    );
    console.log(
      "      tick âge pop  food eau(p) | prod conso gâté | fermes huttes prochain | outils/fact. dans veille(f/p) | bois(+coupe) planches n3 +out +plan | note",
    );
    for (const row of pass.rows) {
      const note = row.drop
        ? "MORT"
        : row.wear && row.tick % 20 === 0
          ? "FACTURE"
          : row.leanNext
            ? "HIVER"
            : "";
      console.log(
        `  t${pad(row.tick, 4)} ${pad(row.age, 3)} ${pad(row.population, 3)} ` +
          `${pad(row.food, 5)} ${pad(row.water, 3)}(${pad(row.pressure, 3)}) | ` +
          `${pad(row.produced, 4)} ${pad(row.consumed, 5)} ${pad(row.spoiled, 4)} | ` +
          `${pad(row.farms, 6)}×${row.farmYield} ${pad(row.huts, 6)} ${pad(row.nextHarvest, 8)} | ` +
          `${pad(row.tools, 6)}/${pad(row.bill, 4)} ${pad(row.eta ?? "-", 4)} ` +
          `${pad(row.resting, 4)}(${row.restingFarms}/${row.restingWells}) | ` +
          `${pad(row.wood, 4)}(+${pad(row.woodMade, 3)}) ${pad(row.planks, 6)} ${pad(row.houses3, 2)} ` +
          `+${pad(row.toolsMade, 2)} +${pad(row.planksMade, 3)} | ${note}`,
      );
    }
    console.log("");
  }
}

export function run(argv: string[]): number {
  const number = (flag: string, fallback: number): number => {
    const at = argv.indexOf(flag);
    if (at < 0) return fallback;
    const value = Number(argv[at + 1]);
    if (!Number.isInteger(value)) throw new Error(`${flag} needs an integer`);
    return value;
  };
  const ticks = number("--ticks", DEFAULT_TICKS);
  const from = number("--from", DEFAULT_FROM);
  const to = number("--to", DEFAULT_TO);
  if (ticks <= 0 || from <= 0 || to < from) throw new Error("bad --ticks/--from/--to");
  const variantAt = argv.indexOf("--variant");
  const variant = (variantAt >= 0 ? argv[variantAt + 1] : "base") as Variant;
  if (!(variant in VARIANTS)) throw new Error(`--variant needs one of ${Object.keys(VARIANTS).join(", ")}`);
  const passAt = argv.indexOf("--pass");
  const which = passAt >= 0 ? argv[passAt + 1] : "best";
  if (which !== "best" && which !== "layered" && which !== "all") {
    throw new Error("--pass needs best, layered or all");
  }
  const gettersAt = argv.indexOf("--getters");
  const getters = (gettersAt >= 0 ? argv[gettersAt + 1] : "managed") as GovernorTuning["getters"];
  if (getters !== "shipped" && getters !== "managed" && getters !== "stock") {
    throw new Error("--getters needs shipped, managed or stock");
  }
  const report = measureFamine(ticks, from, to, variant, which, getters);
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  return 0;
}
