import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { getResourceSummaries } from "@/application/queries/analysis.js";
import { FOOD_PER_FARM_PER_TICK, foodProductionPerTick } from "@/domain/production/production.js";
import { waterCapacity } from "@/domain/storage/storage.js";
import { stockedState, adjacentFree, freeCell, mustOk } from "./helpers.js";

/**
 * Step054 scenario E — famine recovery, re-read on the Step169 law.
 *
 * Step169 (propriétaire, 2026-12-09) a supprimé la famine instantanée : un
 * besoin non servi ne retire plus de colon, il fait baisser la jauge de
 * satisfaction. Ce fichier garde donc ses trois scénarios (E1, E2, E3) et sa
 * question — « le joueur peut-il répondre à un déficit ? » — mais la réponse se
 * lit maintenant sur la jauge, pas sur un plancher de population.
 *
 * Isolation: every pre-existing farm/well/workshop is mothballed so food
 * production is exactly `farms * 12 + 1` (Center trickle), and water is
 * refilled before the recovery phase so the water need cannot confound the
 * food measurement.
 */

const CONFIG = { seed: "famine-e", width: 20, height: 20 };

interface Spec {
  id: string;
  title: string;
  pop: number;
  farms: number;
  wells: number;
  extraHousing: number;
  food: number;
  /** exact balance first, then lose one farm (Step048 expiry shape) */
  shock: boolean;
}

const SPECS: Spec[] = [
  {
    id: "E1",
    title: "déficit à pop 14 — 1 ferme (13/tick), stock 20",
    pop: 14,
    farms: 1,
    wells: 3,
    extraHousing: 4,
    food: 20,
    shock: false,
  },
  {
    id: "E2",
    title: "déficit à pop 30 — 2 fermes (25/tick), stock 30",
    pop: 30,
    farms: 2,
    wells: 3,
    extraHousing: 20,
    food: 30,
    shock: false,
  },
  {
    id: "E3",
    title: "choc d'expiration — pop 13 exactement nourrie (13/tick), puis 1 ferme perdue",
    pop: 13,
    farms: 1,
    wells: 3,
    extraHousing: 0,
    food: 0,
    shock: true,
  },
];

function restFactories(state: GameState): void {
  for (const b of Object.values(state.buildings)) {
    // Step152: the Stone Age opening feeds itself from gathering huts, so a
    // fixture that wants "only the posts I build are working" must rest them
    // too — otherwise five huts outrank the fixture's wells for the workforce.
    if (
      (b.type === "farm" ||
        b.type === "gatheringHut" ||
        b.type === "well" ||
        b.type === "workshop") &&
      b.active
    ) {
      mustOk(applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false }));
    }
  }
}

function build(state: GameState, type: "farm" | "well" | "residence", count: number): void {
  for (let i = 0; i < count; i++) {
    const spot = freeCell(state);
    if (type === "residence") {
      mustOk(applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }));
      continue;
    }
    const road = adjacentFree(state, spot.x, spot.y);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }));
  }
  stepTicks(state, 2); // operational
}

/**
 * Planchers de jauge mesurés (2026-12-09, loi de la moyenne) : un déficit
 * alimentaire ne coûte qu'un tiers de la barre, il ne la met plus à zéro.
 */
const MINIMUM_FLOORS: Record<string, number> = { E1: 81, E2: 75, E3: 76 };

interface Run {
  spec: Spec;
  countdown: number | null;
  balance: number;
  /** Lowest population seen during the deficit: never below the start. */
  minPopulation: number;
  /** Lowest satisfaction seen during the deficit. */
  satisfactionFloor: number;
  /** Satisfaction after the player's answer (waking every food post). */
  satisfactionRecovered: number;
  recoveryProduction: number;
  recoveryStaffedFarms: number;
}

function run(spec: Spec): Run {
  const state = stockedState(CONFIG);
  state.resources.money = 5000;
  restFactories(state);
  build(state, "farm", spec.farms);
  build(state, "well", spec.wells);
  build(state, "residence", spec.extraHousing);
  state.population = spec.pop;
  state.resources.food = spec.food;
  state.resources.water = 5000;

  // what the UI shows while paused, before a single tick of deficit
  const forecast = getResourceSummaries(state).food;

  if (spec.shock) {
    stepTicks(state, 3); // exact balance holds
    const farm = Object.values(state.buildings).find((b) => b.type === "farm" && b.active);
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: farm!.id, active: false }));
  }

  let minPopulation = state.population;
  let satisfactionFloor = state.satisfaction;
  for (let i = 0; i < 40; i++) {
    stepTicks(state, 1);
    minPopulation = Math.min(minPopulation, state.population);
    satisfactionFloor = Math.min(satisfactionFloor, state.satisfaction);
  }
  // Step169: the deficit costs satisfaction, never a colonist. La nourriture
  // est UN besoin sur trois : un déficit la fait baisser d'un tiers, pas de
  // toute la barre (mesuré : E1 81, E2 75, E3 76).
  expect(minPopulation).toBeGreaterThanOrEqual(spec.pop);
  expect(MINIMUM_FLOORS[spec.id]).toBeDefined();

  // player answer: wake every food post — farms and the opening's gathering
  // huts (Step152: a band's answer to a deficit is to put people back on the
  // land as much as to sow)
  for (const b of Object.values(state.buildings)) {
    if ((b.type === "farm" || b.type === "gatheringHut") && !b.active) {
      mustOk(applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true }));
    }
  }
  // measure the equilibrium, not the first gain. Water is held at capacity
  // every tick so the water need cannot stop the recovery we are measuring.
  for (let i = 0; i < 60; i++) {
    state.resources.water = waterCapacity(state);
    stepTicks(state, 1);
  }

  return {
    spec,
    countdown: forecast.ticksRemaining,
    balance: forecast.balancePerTick,
    minPopulation,
    satisfactionFloor,
    satisfactionRecovered: state.satisfaction,
    recoveryProduction: foodProductionPerTick(state),
    recoveryStaffedFarms: Object.values(state.buildings).filter((b) => b.type === "farm" && b.staffed)
      .length,
  };
}

describe("Step054 E — récupération après famine, relue sur la jauge (Step169)", () => {
  const results: Run[] = [];

  for (const spec of SPECS) {
    it(`${spec.id} — ${spec.title}`, () => {
      const result = run(spec);
      results.push(result);
      // Le déficit est réel : la jauge descend de son tiers, jusqu'au plancher
      // mesuré de ce scénario — et la réponse du joueur la fait remonter, sans
      // qu'aucun colon ne parte.
      expect(result.satisfactionFloor).toBe(MINIMUM_FLOORS[result.spec.id]);
      expect(result.satisfactionRecovered).toBeGreaterThan(result.satisfactionFloor);
    });
  }

  it("prints the measurement table", () => {
    const header =
      "| scénario | pop départ | production | conso | balance | compte à rebours | pop mini | jauge mini | jauge reprise | prod. reprise | fermes staffées |\n" +
      "|---|---|---|---|---|---|---|---|---|---|---|\n";
    const rows = results
      .map(
        (r) =>
          `| ${r.spec.id} | ${r.spec.pop} | ${r.spec.farms * FOOD_PER_FARM_PER_TICK + 1} | ${r.spec.pop} | ${r.balance} | ${
            r.countdown === null ? "équilibre exact" : r.countdown + " ticks"
          } | ${r.minPopulation} | ${r.satisfactionFloor} | ${r.satisfactionRecovered} | ${r.recoveryProduction} | ${r.recoveryStaffedFarms} |`,
      )
      .join("\n");
    console.log("Step054 E measurement:\n" + header + rows);
    expect(results).toHaveLength(SPECS.length);
  });
});
