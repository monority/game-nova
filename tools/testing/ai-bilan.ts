/**
 * What the AI player reads in its end-of-age bilan (read-only).
 *
 * Plays the repository's own player (`playGame`) on the shipped board, and each
 * time an age's door opens, prints the line the game would show: the real
 * `bilanCopy`, fed with the same readings `src/app/session.ts` hands the
 * objective banner. It also samples the run and counts every population drop,
 * so a long game can be read without replaying it. Nothing is reimplemented,
 * and no file under `src/` moves.
 *
 * Usage: node tools/testing/ai-bilan.mjs [--ticks N] [--getters managed|stock]
 *        [--opening village|d2] [--json]
 *
 * `--getters` (Step161) swaps the player's wood-chain rule, not the game's:
 * `stock` keeps the chain awake while the granary holds food.
 *
 * The board is the VILLAGE one by default: since Step167 the game ships an
 * empty village, a Centre and a start kit, and that is the board a player
 * actually plays. The old D2 colony (fourteen houses, a closed equilibrium)
 * stays reachable as `--opening d2` for the earlier readings, but it is no
 * longer the reference — a measurement of a board nobody plays is not a
 * measurement of the game.
 */
import { bilanCopy } from "@/app/ui/copy/objective.js";
import { maxAge } from "@/content/progression.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { housingCapacity } from "@/domain/population/population.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import type { GameState } from "@/domain/simulation/state.js";
import {
  BEST_MEASURED_TUNING,
  LAYERED_TUNING,
  SHIPPED_TUNING,
  playGame,
  type GovernorTuning,
} from "../../tests/selfplay.governor.js";

const DEFAULT_TICKS = 600;
/** Five seasons between two readings: coarse enough to keep the log short. */
const SAMPLE_EVERY = 75;

interface Door {
  age: number;
  tick: number;
  population: number;
  ageStartPopulation: number;
  techs: number;
  food: number;
  text: string | null;
}

interface Sample {
  tick: number;
  age: number;
  population: number;
  housing: number;
  buildings: number;
  techs: number;
  food: number;
  water: number;
  wood: number;
  stone: number;
  planks: number;
}

interface Drop {
  tick: number;
  from: number;
  to: number;
  food: number;
  water: number;
  pressure: number;
}

interface Pass {
  label: string;
  /** The player rule actually played (`managed` unless `--getters stock`). */
  getters: GovernorTuning["getters"];
  /** The board played (`village` unless `--opening d2`). */
  opening: "d2" | "village";
  doors: Door[];
  samples: Sample[];
  drops: Drop[];
  zeroFoodTicks: number;
  zeroWaterTicks: number;
  minPopulation: number;
  minFood: number;
  minWater: number;
  finalAge: number;
  finalTick: number;
  finalPopulation: number;
  finalHousing: number;
  finalBuildings: number;
  finalTechs: number;
  finalResources: GameState["resources"];
}

/** One point of the long run: the state as `refreshStats` would read it. */
function readSample(state: GameState): Sample {
  return {
    tick: state.tick,
    age: state.age,
    population: state.population,
    housing: housingCapacity(state),
    buildings: Object.keys(state.buildings).length,
    techs: state.researchedTechs.length,
    food: Math.floor(state.resources.food),
    water: Math.floor(state.resources.water),
    wood: Math.floor(state.resources.wood),
    stone: Math.floor(state.resources.stone),
    planks: Math.floor(state.resources.planks),
  };
}

/** The banner's readings, exactly as `refreshStats` builds them. */
function readDoor(state: GameState): Door {
  const finalAge = state.age >= maxAge();
  return {
    age: state.age,
    tick: state.tick,
    population: state.population,
    ageStartPopulation: state.ageStartPopulation,
    techs: state.researchedTechs.length,
    food: state.resources.food,
    text: bilanCopy({
      age: state.age,
      tick: state.tick,
      population: state.population,
      ageStartPopulation: state.ageStartPopulation,
      techs: state.researchedTechs.length,
      food: state.resources.food,
      canAdvance: true,
      finalAge,
    }),
  };
}

function playPass(
  label: string,
  tuning: GovernorTuning,
  tickBudget: number,
  sampleEvery: number,
  opening: "d2" | "village",
): Pass {
  const doors = new Map<number, Door>();
  const samples: Sample[] = [];
  let minPopulation = Number.POSITIVE_INFINITY;
  let minFood = Number.POSITIVE_INFINITY;
  let minWater = Number.POSITIVE_INFINITY;
  let previousPopulation = -1;
  const drops: Drop[] = [];
  let zeroFoodTicks = 0;
  let zeroWaterTicks = 0;
  const result = playGame({
    stopEarly: false,
    housingCap: 24,
    growthCap: 48,
    config: SHIPPED_WORLD_CONFIG,
    opening,
    tickBudget,
    tuning,
    onTick: (state) => {
      if (previousPopulation >= 0 && state.population < previousPopulation) {
        drops.push({
          tick: state.tick,
          from: previousPopulation,
          to: state.population,
          food: Math.floor(state.resources.food),
          water: Math.floor(state.resources.water),
          pressure: state.waterPressure,
        });
      }
      previousPopulation = state.population;
      if (state.resources.food <= 0) zeroFoodTicks += 1;
      if (state.resources.water <= 0) zeroWaterTicks += 1;
      minPopulation = Math.min(minPopulation, state.population);
      minFood = Math.min(minFood, state.resources.food);
      minWater = Math.min(minWater, state.resources.water);
      if (state.tick % sampleEvery === 0) samples.push(readSample(state));
      if (!canAdvanceAge(state)) return;
      // The loop advances the age just after this tick: read the door once.
      if (!doors.has(state.age)) doors.set(state.age, readDoor(state));
    },
  });
  // One trajectory per pass: the doors and the samples come from the same
  // `onTick`, so no second run is needed to describe the long one.
  return {
    label,
    getters: tuning.getters,
    opening,
    doors: [...doors.values()].sort((a, b) => a.age - b.age),
    samples,
    drops,
    zeroFoodTicks,
    zeroWaterTicks,
    minPopulation,
    minFood: Math.floor(minFood),
    minWater: Math.floor(minWater),
    finalAge: result.state.age,
    finalTick: result.state.tick,
    finalPopulation: result.state.population,
    finalHousing: housingCapacity(result.state),
    finalBuildings: Object.keys(result.state.buildings).length,
    finalTechs: result.state.researchedTechs.length,
    finalResources: { ...result.state.resources },
  };
}

export interface AiBilanReport {
  passes: Pass[];
}

export function measureAiBilan(
  tickBudget = DEFAULT_TICKS,
  getters: GovernorTuning["getters"] = "managed",
  opening: "d2" | "village" = "village",
): AiBilanReport {
  // About 40 readings per pass, whatever the budget: a long run must stay
  // readable without replaying it to describe it.
  const sampleEvery = Math.max(SAMPLE_EVERY, Math.ceil(tickBudget / 40));
  const withGetters = (tuning: GovernorTuning) => ({ ...tuning, getters });
  return {
    passes: [
      // The shipped posture stays the shipped posture: `--getters` varies the
      // competent player, it does not rewrite the one the game ships.
      playPass("AI livrée (SHIPPED_TUNING)", SHIPPED_TUNING, tickBudget, sampleEvery, opening),
      playPass(
        "Meilleur joueur mesuré (BEST_MEASURED)",
        withGetters(BEST_MEASURED_TUNING),
        tickBudget,
        sampleEvery,
        opening,
      ),
      playPass(
        "Joueur par couches (LAYERED)",
        withGetters(LAYERED_TUNING),
        tickBudget,
        sampleEvery,
        opening,
      ),
    ],
  };
}

export function printReport(report: AiBilanReport): void {
  for (const pass of report.passes) {
    console.log(
      `${pass.label} — getters ${pass.getters} — ${pass.finalTick} ticks on the ${pass.opening} board`,
    );
    if (pass.doors.length === 0) {
      console.log("  aucune porte ouverte");
    }
    for (const door of pass.doors) {
      console.log(
        `  porte de l'âge ${door.age}: t${door.tick} · colonie ${door.population} ` +
          `(base ${door.ageStartPopulation}) · ${door.techs} technos · ${door.food} nourritures`,
      );
      console.log(`  bilan affiché : « ${door.text} »`);
    }
    for (const sample of pass.samples) {
      console.log(
        `    t${sample.tick} · âge ${sample.age} · pop ${sample.population}/${sample.housing} · ` +
          `${sample.buildings} bâts · ${sample.techs} technos · food ${sample.food} · ` +
          `eau ${sample.water} · bois ${sample.wood} · pierre ${sample.stone} · planches ${sample.planks}`,
      );
    }
    console.log(
      `  minimums : pop ${pass.minPopulation} · food ${pass.minFood} · eau ${pass.minWater} · ` +
        `ticks à 0 food ${pass.zeroFoodTicks} · ticks à 0 eau ${pass.zeroWaterTicks}`,
    );
    const dropText = pass.drops.length
      ? pass.drops
          .map(
            (drop) =>
              `t${drop.tick} ${drop.from}->${drop.to} (food ${drop.food}, eau ${drop.water}, pression ${drop.pressure})`,
          )
          .join(", ")
      : "aucune";
    console.log(`  pertes de population : ${dropText}`);
    console.log(
      `  fin : âge ${pass.finalAge}, t${pass.finalTick}, pop ${pass.finalPopulation}/${pass.finalHousing} · ` +
        `${pass.finalBuildings} bâts · ${pass.finalTechs} technos · ` +
        `food ${pass.finalResources.food} · eau ${pass.finalResources.water} · ` +
        `bois ${pass.finalResources.wood} · pierre ${pass.finalResources.stone} · planches ${pass.finalResources.planks}`,
    );
    console.log("");
  }
}

export function run(argv: string[]): number {
  const flag = argv.indexOf("--ticks");
  const ticks = flag >= 0 && argv[flag + 1] ? Number(argv[flag + 1]) : DEFAULT_TICKS;
  if (!Number.isInteger(ticks) || ticks <= 0) throw new Error("--ticks needs a positive integer");
  const gettersAt = argv.indexOf("--getters");
  const getters = (gettersAt >= 0 ? argv[gettersAt + 1] : "managed") as GovernorTuning["getters"];
  if (getters !== "shipped" && getters !== "managed" && getters !== "stock") {
    throw new Error("--getters needs shipped, managed or stock");
  }
  const openingAt = argv.indexOf("--opening");
  const opening = (openingAt >= 0 ? argv[openingAt + 1] : "village") as "d2" | "village";
  if (opening !== "d2" && opening !== "village") {
    throw new Error("--opening needs d2 or village");
  }
  const report = measureAiBilan(ticks, getters, opening);
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  return 0;
}