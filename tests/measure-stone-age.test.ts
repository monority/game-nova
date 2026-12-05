import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import type { WorldConfig } from "@/domain/world/world.js";
import { housingCapacity } from "@/domain/population/population.js";
import {
  BEST_MEASURED_RESIDENCE,
  BEST_MEASURED_TUNING,
  ELECTED_DEPOSIT_POLICY,
  ELECTED_PARK_PLACEMENT,
  playGame,
  SELFPLAY_CONFIG,
  SHIPPED_TUNING,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
} from "./selfplay.governor.js";

/**
 * P0 (2026-12-04, opt-in) — le banc de l'âge de pierre, sur la carte du jeu.
 *
 *   MEASURE_STONE_AGE=1 node node_modules/vitest/vitest.mjs run tests/measure-stone-age.test.ts
 *
 * Trois défauts du banc des Steps 032–151 sont mesurés ici, un par ligne :
 *
 *  1. la carte : `SELFPLAY_CONFIG` (60 + 40) date de 2026-10, le jeu livre
 *     120 + 120 (`SHIPPED_WOOD_DEPOSITS` de `src/content/world.ts`) ;
 *  2. le joueur : il posait UN camp et le laissait sur la pile vidée — 1 500
 *     ticks finissaient à l'âge 1 avec 120 bois intacts à deux cellules
 *     (Step151 §9.1.5) ;
 *  3. le camp : `relocateCamp` (nouveau, faux par défaut) retire le camp mort
 *     et le repose à côté de la plus grosse pile vivante, en bois et sur une
 *     route — le geste d'un joueur de pierre, pas une règle du jeu.
 *
 * Rien dans `src/` ne lit ce banc : c'est un instrument, et aucun pin existant
 * ne bouge tant que la ligne n'est pas re-mesurée (P5).
 */

const ENABLED = import.meta.env.MEASURE_STONE_AGE === "1";

function readLine(name: string, result: ReturnType<typeof playGame>) {
  const state = result.state;
  const buildings = Object.values(state.buildings);
  const camps = buildings.filter((b) => b.type === "lumberCamp");
  return {
    name,
    age: state.age,
    pop: state.population,
    housing: housingCapacity(state),
    buildings: buildings.length,
    operational: buildings.filter((b) => b.status === "operational").length,
    techs: [...state.researchedTechs],
    camps: camps.map((b) => `${b.x},${b.y}`),
    quarries: buildings.filter((b) => b.type === "quarry").length,
    wood: Math.floor(state.resources.wood),
    stone: Math.floor(state.resources.stone),
    food: Math.floor(state.resources.food),
    money: Math.floor(state.resources.money),
    phases: result.phases.join(" "),
    trajTail: result.traj.slice(-5),
    woodLeft: Object.entries(state.woodDeposits)
      .map(([key, deposit]) => `${key}:${deposit.remaining}`)
      .join(" "),
  };
}

function play(
  config: WorldConfig,
  campCap: number,
  tickBudget: number,
  relocateCamp: boolean,
  tuning: GovernorTuning = SHIPPED_TUNING,
  residencePolicy: ResidenceUpgradePolicy = "never",
) {
  return playGame({
    stopEarly: false,
    housingCap: 24,
    config,
    tickBudget,
    campCap,
    residencePolicy,
    tuning,
    depositPolicy: ELECTED_DEPOSIT_POLICY,
    parkPlacement: ELECTED_PARK_PLACEMENT,
    preGateChain: false,
    relocateCamp,
  });
}

describe.skipIf(!ENABLED)("stone age — P0 bench (opt-in)", () => {
  it("measures the board, the player and the camp move", { timeout: 240_000 }, () => {
    const lines = [
      readLine("2026-10 bench (60+40), shipped player", play(SELFPLAY_CONFIG, 1, 1500, false)),
      readLine("shipped board (120+120), shipped player", play(SHIPPED_WORLD_CONFIG, 1, 1500, false)),
      readLine("shipped board, camp moves", play(SHIPPED_WORLD_CONFIG, 1, 1500, true)),
      readLine("shipped board, camp moves, 3 camps", play(SHIPPED_WORLD_CONFIG, 3, 1500, true)),
      readLine("shipped board, camp moves, 3000 ticks", play(SHIPPED_WORLD_CONFIG, 3, 3000, true)),
      // Le seul réglage du joueur qui change ici : `advance: "opportunist"` et
      // la maison préférée. Le joueur livré n'avance QUE de l'âge 1 à l'âge 2
      // (`mayAdvance = state.age === 1`), donc les lignes ci-dessus ne peuvent
      // pas dire si l'âge 3 est atteignable — c'est la question de §9 P0.
      readLine(
        "shipped board, camp moves, competent posture",
        play(SHIPPED_WORLD_CONFIG, 3, 3000, true, BEST_MEASURED_TUNING, BEST_MEASURED_RESIDENCE),
      ),
    ];
    for (const line of lines) console.log(JSON.stringify(line));
    expect(lines).toHaveLength(6);
  });
});
