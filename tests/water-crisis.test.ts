import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createBuilding } from "@/domain/building/building.js";
import { allRoadCells } from "@/domain/road/road.js";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepSimulation, stepTicks } from "@/domain/simulation/tick.js";
import {
  assignJobs,
  ordinaryWaterCapacity,
  updateWaterReserveLatch,
  waterWorkerReserve,
} from "@/domain/jobs/jobs.js";
import {
  foodProductionPerTick,
  waterProductionPerTick,
} from "@/domain/production/production.js";
import {
  parseSave,
  parseSaveString,
  saveToString,
  serialize,
} from "@/application/persistence/save.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getAlerts } from "@/application/queries/analysis.js";
import { housingCapacity } from "@/domain/population/population.js";
import {
  WATER_CRISIS_MAX_TICKS,
  WATER_PRESSURE_GRAVE_THRESHOLD,
  waterEmergencyCost,
} from "@/domain/water/water.js";
import {
  MAINTENANCE_PER_OPERATIONAL_BUILDING_PER_TICK,
  TAX_PER_INHABITANT_PER_TICK,
  maintenancePerTick,
  taxesPerTick,
} from "@/domain/economy/economy.js";
import { waterEmergencyCostPerTick } from "@/domain/economy/economy.bills.js";
import { resolveRules } from "@/content/difficulties.js";
import { stockedState, adjacentFree, freeCell, mustOk, stripToAnchor } from "./helpers.js";

/** Step170 : la facture d'eau reçoit ses règles ; ces cas testent la difficulté livrée. */
const WATER_RULES = resolveRules().water;

/**
 * Step079 — the consequences of a prolonged hydric crisis, on the tick's own
 * integers. Step169 (propriétaire, 2026-12-09) a retiré le DÉPART hydrique :
 * la soif ne retire plus de colon, elle fait baisser la jauge de satisfaction.
 * Ce qui reste ici est la facture d'urgence (un sou par colon non servi, dès
 * la pression 75) et le compteur de crise, devenu une MESURE (depuis combien de
 * ticks la pression est au maximum).
 *
 * The anchor-only colony keeps the money arithmetic legible: no upkeep to pay,
 * no commerce, no housing, so a tick's money delta is exactly `taxes − bill`.
 */

const CONFIG = { seed: "water-crisis-test", width: 16, height: 16 };

/** Anchor-only colony with no wells: the tick serves exactly the stock. */
function crisisState(population: number, water: number): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.population = population;
  state.resources.food = 1000;
  state.resources.water = water;
  state.resources.money = 100;
  return state;
}

/**
 * Isolation detail: these rules are about THIRST, so the granary is restocked
 * before every tick. Otherwise the base storage cap (which trims the 1 000 down
 * to a few dozen) plus starvation removes colonists of its own and the test
 * would measure hunger while claiming to measure water. Food is pinned to a
 * value the clamp trims anyway, so the trajectory stays deterministic.
 */
function stepWater(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    state.resources.food = 1000;
    stepSimulation(state);
  }
}

describe("emergency water bill (rule A)", () => {
  it("charges one coin per unserved colonist, and only from pressure 75", () => {
    expect(waterEmergencyCost(0, 10, WATER_RULES)).toBe(0);
    expect(waterEmergencyCost(74, 4, WATER_RULES)).toBe(0);
    expect(waterEmergencyCost(WATER_PRESSURE_GRAVE_THRESHOLD, 4, WATER_RULES)).toBe(4);
    expect(waterEmergencyCost(75, 1, WATER_RULES)).toBe(1);
    expect(waterEmergencyCost(100, 10, WATER_RULES)).toBe(10);
    // nobody thirsty is no bill, whatever the gauge says.
    expect(waterEmergencyCost(90, 0, WATER_RULES)).toBe(0);
    expect(waterEmergencyCost(90, -3, WATER_RULES)).toBe(0);
  });

  it("leaves the money untouched below 75, even with a thirsty colonist", () => {
    // 9 served of 10 = 90 %, a light deficit: the gauge holds at 74.
    const state = crisisState(10, 9);
    state.waterPressure = 74;
    expect(getColonyStats(state).waterUnserved).toBe(1);
    expect(waterEmergencyCostPerTick(state)).toBe(0); // 1 thirsty, below the band
    stepWater(state, 1);
    expect(state.waterPressure).toBe(74);
    expect(state.resources.money).toBe(110); // taxes 10, no bill
    expect(waterEmergencyCostPerTick(state)).toBe(0); // now dry, still below 75
  });

  it("bills the same colony from 75, at the tick's own shortfall", () => {
    const state = crisisState(10, 9);
    state.waterPressure = 75;
    stepWater(state, 1);
    expect(state.resources.money).toBe(109); // taxes 10 − 1 unserved
  });

  it("bills four colonists at 4/tick and keeps the gauge rising", () => {
    const state = crisisState(10, 6);
    state.waterPressure = 90;
    stepWater(state, 1);
    expect(state.resources.money).toBe(106); // 100 + 10 − 4
    expect(state.waterPressure).toBe(91); // 60 % covers: severe, +1
  });

  it("stops at the very tick coverage is complete, whatever the gauge says", () => {
    const state = crisisState(10, 50);
    state.waterPressure = 90;
    stepWater(state, 1);
    expect(state.resources.money).toBe(110); // nobody unserved: no bill
    expect(state.waterPressure).toBe(89); // the gauge still recovers 1/tick
  });

  it("never produces a negative treasury or a debt", () => {
    // 16 colonists pay 16 taxes and owe 16 in water, plus 1 of crowding:
    // the net deficit is real, the treasury stops at zero.
    const state = crisisState(16, 0);
    state.resources.money = 0;
    state.waterPressure = 95;
    for (let i = 0; i < 10; i++) {
      stepWater(state, 1);
      expect(state.resources.money).toBeGreaterThanOrEqual(0);
    }
    expect(state.resources.money).toBe(0);
    expect(getColonyStats(state).netMoneyPerTick).toBeLessThan(0);
  });

  it("keeps taxes and maintenance exactly as they were", () => {
    expect(TAX_PER_INHABITANT_PER_TICK).toBe(1);
    expect(MAINTENANCE_PER_OPERATIONAL_BUILDING_PER_TICK).toBe(1);
    const state = crisisState(10, 0);
    state.waterPressure = 90;
    expect(taxesPerTick(state)).toBe(10);
    expect(maintenancePerTick(state)).toBe(0);
    expect(getColonyStats(state).taxesPerTick).toBe(10);
  });

  it("re-bills from the first tick a reactivated well actually produces", () => {
    // Step167-bis: un puits sert dix bouches, donc la colonie doit dépasser
    // dix pour qu'une facture existe encore. Douze laissent deux non servis.
    const state = crisisState(12, 0);
    // L'entretien commence à l'âge 3 (propriétaire, 2026-12-05) : la ligne
    // « taxes − entretien − facture » que ce test lit n'existe qu'à partir là.
    state.age = 3;
    const road = freeCell(state);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
    const spot = adjacentFree(state, road.x, road.y);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: spot.x, y: spot.y }));
    stepWater(state, 2); // operational, and staffed by the end of the second tick
    state.resources.money = 1000; // the two construction ticks earned their own taxes

    const well = Object.values(state.buildings).find((b) => b.type === "well");
    if (!well) throw new Error("expected a well");
    state.resources.water = 0;
    state.waterPressure = 90;
    expect(waterEmergencyCostPerTick(state)).toBe(2); // 10 served of 12

    // active: taxes 12 − upkeep 1 − bill 2
    stepWater(state, 1);
    expect(state.resources.money).toBe(1009);

    // mothballed: no upkeep, no water, bill 12
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: well.id, active: false }));
    stepWater(state, 1);
    expect(state.resources.money).toBe(1009 + 12 - 12);

    // reactivated: staffing is assigned at the END of this tick, so the well
    // still produces nothing — the bill stays at the full 12
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: well.id, active: true }));
    state.resources.water = 0;
    stepWater(state, 1);
    expect(state.resources.money).toBe(1009 - 1); // taxes 12 − upkeep 1 − bill 12

    // and from the next tick it serves 10 colonists: bill 2
    stepWater(state, 1);
    expect(state.resources.money).toBe(1009 - 1 + 9); // taxes 12 − upkeep 1 − bill 2
  });
});

describe("hydric crisis is a measure, never a departure (Step169)", () => {
  it("counts the consecutive ticks at maximum pressure and stops at the ceiling", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 3);
    expect(state.waterCrisisTicks).toBe(3);
    stepWater(state, 20);
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });

  it("resets the counter at 99", () => {
    const state = crisisState(10, 9); // 90 %: the gauge holds
    state.waterPressure = 99;
    state.waterCrisisTicks = 9;
    stepWater(state, 1);
    expect(state.waterPressure).toBe(99);
    expect(state.waterCrisisTicks).toBe(0); // one tick below the maximum
    expect(state.population).toBe(10);
  });

  it("removes nobody, however long the crisis lasts", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 40);
    // Step169: thirst no longer takes a colonist. La jauge de satisfaction est
    // le seul juge : ici elle tombe à 50 — le seuil lui-même, l'eau n'étant
    // qu'un besoin sur trois — et le compteur de départ ne court donc jamais.
    expect(state.population).toBe(10);
    expect(state.satisfaction).toBe(50);
    stepWater(state, 200);
    expect(state.population).toBe(10);
  });

  it("stops immediately when the gauge drops below its maximum", () => {
    const state = crisisState(10, 50);
    state.tick = 9;
    state.waterPressure = 99; // full coverage: the gauge falls instead of rising
    stepWater(state, 1);
    expect(state.tick).toBe(10);
    expect(state.waterPressure).toBe(98);
    expect(state.population).toBe(10);
  });

  it("keeps the simulation valid at the smallest colony", () => {
    const state = crisisState(2, 0);
    state.waterPressure = 100;
    stepWater(state, 40);
    expect(state.population).toBe(2);
    expect(state.waterPressure).toBe(100);
    expect(Number.isFinite(state.resources.money)).toBe(true);
  });

  it("does not grow a colony while the shortage lasts", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 20);
    expect(state.population).toBe(10); // no departure, and no bed to admit into
  });

  it("recalculates the need on the colony that is still there", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 10);
    expect(state.population).toBe(10);
    expect(getColonyStats(state).waterUnserved).toBe(10);
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });
});

describe("determinism and persistence (rule D)", () => {
  it("is bit-identical across two identical runs", () => {
    const a = crisisState(10, 0);
    const b = crisisState(10, 0);
    a.waterPressure = 95;
    b.waterPressure = 95;
    stepWater(a, 40);
    stepWater(b, 40);
    expect(a.population).toBe(b.population);
    expect(saveToString(a)).toBe(saveToString(b));
  });

  it("keeps the crisis counter across a save taken mid-cadence", () => {
    // Step169 : la soif ne retire plus de colon — le compteur critique reste
    // une mesure (il plafonne à dix ticks), et il doit survivre à la sauvegarde.
    const straight = crisisState(10, 0);
    straight.waterPressure = 100;
    stepWater(straight, 20);

    const saved = crisisState(10, 0);
    saved.waterPressure = 100;
    stepWater(saved, 15);
    const reloaded = parseSaveString(saveToString(saved));
    stepWater(reloaded, 5);

    expect(reloaded.tick).toBe(20);
    expect(reloaded.population).toBe(10);
    expect(reloaded.waterCrisisTicks).toBe(straight.waterCrisisTicks);
    expect(saveToString(reloaded)).toBe(saveToString(straight));
  });
});

describe("crisis copy", () => {
  it("states the bill only while it is being paid", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 80;
    const billLine = getAlerts(state).find((a) => a.message.startsWith("Pression d'eau :"));
    expect(billLine?.message).toContain("eau d'urgence -10/tick");

    const covered = crisisState(10, 50);
    covered.waterPressure = 80;
    const coveredLine = getAlerts(covered).find((a) => a.message.startsWith("Pression d'eau :"));
    expect(coveredLine?.message).not.toContain("eau d'urgence");
  });

  it("names the satisfaction fall at the maximum, with its measured counter", () => {
    // Step169 : la ligne dit ce qui se passe VRAIMENT — la satisfaction baisse
    // tant que l'eau manque — et depuis combien de ticks la pression est au
    // maximum. Elle ne promet plus de départ : la soif n'en cause plus.
    const state = crisisState(10, 0);
    state.waterCrisisTicks = 3;
    state.waterPressure = 100;
    const line = getAlerts(state).find((a) => a.message.startsWith("Pression d'eau :"));
    expect(line?.message).toContain("satisfaction en baisse");
    expect(line?.message).toContain(`pression maximale depuis 3/${String(WATER_CRISIS_MAX_TICKS)} ticks`);
    expect(line?.message).not.toContain("colon part");
  });

  it("exposes the unserved count and the bill for the panel", () => {
    const state = crisisState(10, 6);
    state.waterPressure = 80;
    const stats = getColonyStats(state);
    expect(stats.waterUnserved).toBe(4);
    expect(stats.waterEmergencyCostPerTick).toBe(4);
    expect(stats.waterCoveragePercent).toBe(60);
    // housing is untouched by this rule: the anchor-only colony has none
    expect(housingCapacity(state)).toBe(0);
  });
});

describe("consecutive critical ticks (Step081 counting)", () => {
  it("counts the tick that reaches 100 as the first critical tick", () => {
    const state = crisisState(10, 0);
    stepWater(state, 24); // 4 points per tick: 96 after twenty-four
    expect(state.waterPressure).toBe(96);
    expect(state.waterCrisisTicks).toBe(0);
    stepWater(state, 1);
    expect(state.waterPressure).toBe(100);
    expect(state.waterCrisisTicks).toBe(1);
    expect(state.population).toBe(10);
  });

  it("counts to the ceiling and departs nobody (Step169)", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 9);
    expect(state.waterCrisisTicks).toBe(9);
    expect(state.population).toBe(10);
    stepWater(state, 1);
    expect(state.population).toBe(10); // the tenth tick is a reading, not a death
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });

  it("restarts a full count after an interruption, with no premature departure", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    stepWater(state, 7);
    expect(state.waterCrisisTicks).toBe(7);

    // one tick of full coverage: the seven ticks are lost, not paused.
    state.resources.water = 40;
    stepWater(state, 1);
    expect(state.waterCrisisTicks).toBe(0);
    expect(state.waterPressure).toBe(99);
    expect(state.population).toBe(10);

    // new crisis: back to 100 on the very next tick, count starts again at 1.
    state.resources.water = 0;
    stepWater(state, 1);
    expect(state.waterPressure).toBe(100);
    expect(state.waterCrisisTicks).toBe(1);
    stepWater(state, 8);
    expect(state.waterCrisisTicks).toBe(9);
    expect(state.population).toBe(10); // nine ticks, nobody leaves
    stepWater(state, 1);
    expect(state.population).toBe(10); // the tenth neither (Step169)
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });

  it("freezes the counter at its ceiling instead of banking departures", () => {
    const state = crisisState(2, 0);
    state.waterPressure = 100;
    stepWater(state, 30);
    expect(state.population).toBe(2);
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });
});

describe("save v21 (Step081 counter)", () => {
  it("migrates a v20 save to a zero counter and departs nobody on load", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 80;
    state.waterReserveLatched = true; // a pre-latch colony at 80 reserved
    const legacy = { ...serialize(state), formatVersion: 20 } as Record<string, unknown>;
    delete legacy.waterCrisisTicks;
    const migrated = parseSave(legacy);
    expect(migrated.waterCrisisTicks).toBe(0);
    expect(migrated).toEqual({ ...state, waterCrisisTicks: 0 });
    expect(migrated.population).toBe(10);
  });

  it("round-trips the counter exactly", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    state.waterCrisisTicks = 7;
    expect(parseSaveString(saveToString(state))).toEqual(state);
  });

  it("rejects an impossible counter", () => {
    const state = crisisState(10, 0);
    const doc = serialize(state) as unknown as Record<string, unknown>;
    expect(() => parseSave({ ...doc, waterCrisisTicks: -1 })).toThrow(/waterCrisisTicks/);
    expect(() => parseSave({ ...doc, waterCrisisTicks: 3.5 })).toThrow(/waterCrisisTicks/);
    expect(() =>
      parseSave({ ...doc, waterCrisisTicks: WATER_CRISIS_MAX_TICKS + 1 }),
    ).toThrow(/waterCrisisTicks/);
  });

  it("resumes exactly three critical ticks after a save taken at seven", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    state.waterCrisisTicks = 7;
    const resumed = parseSaveString(saveToString(state));
    stepWater(resumed, 2);
    expect(resumed.population).toBe(10);
    expect(resumed.waterCrisisTicks).toBe(9);
    stepWater(resumed, 1);
    expect(resumed.population).toBe(10); // a reading, never a departure
    expect(resumed.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });

  it("applies a loaded mature counter as a reading, not as a departure", () => {
    const state = crisisState(10, 0);
    state.waterPressure = 100;
    state.waterCrisisTicks = WATER_CRISIS_MAX_TICKS;
    stepWater(state, 1);
    expect(state.population).toBe(10);
    expect(state.waterCrisisTicks).toBe(WATER_CRISIS_MAX_TICKS);
  });
});

describe("hydric worker reserve (Step081 rule C)", () => {
  /** Colony of `farms` farms and `wells` wells, each on its own road. */
  function workplace(
    population: number,
    farms: number,
    wells: number,
    pressure: number,
    wellsWithRoad = true,
  ): GameState {
    const state = stockedState(CONFIG);
    stripToAnchor(state);
    state.resources.money = 10000;
    state.resources.food = 1000;
    const add = (type: "farm" | "well", withRoad: boolean) => {
      const spot = freeCell(state);
      if (withRoad) {
        const road = adjacentFree(state, spot.x, spot.y);
        mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
      }
      mustOk(applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }));
    };
    for (let i = 0; i < farms; i++) add("farm", true);
    for (let i = 0; i < wells; i++) add("well", wellsWithRoad);
    // Step167 P3: the satisfaction law reads the beds, so a colony of twelve
    // mouths with no house is now a *discontent* colony and loses a colonist
    // every sixty ticks — which would be measured by this fixture instead of
    // the water reserve it is about. One house per colonist, under the ladder
    // that still gives one bed per house (Step167 P2 makes it four).
    for (let i = 0; i < population; i++) {
      const spot = freeCell(state);
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
    }
    stepTicks(state, 2); // operational
    state.population = population;
    state.waterPressure = pressure;
    // Step082b: the grave band arms the reserve; the latch only decides how
    // long it holds below it.
    state.waterReserveLatched = pressure >= WATER_PRESSURE_GRAVE_THRESHOLD;
    return state;
  }

  function staffed(state: GameState): { farms: number; wells: number; posts: number } {
    let farms = 0;
    let wells = 0;
    let posts = 0;
    for (const building of Object.values(state.buildings)) {
      if (!building.staffed) continue;
      posts += 1;
      if (building.type === "farm") farms += 1;
      if (building.type === "well") wells += 1;
    }
    return { farms, wells, posts };
  }

  it("staffs both at population 10 with five of each", () => {
    const state = workplace(10, 5, 5, 75);
    expect(waterWorkerReserve(state)).toBe(1); // ceil(10 / 10)
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 5, wells: 5, posts: 10 });
    expect(waterProductionPerTick(state)).toBe(50);
    expect(foodProductionPerTick(state)).toBe(61); // 5 farms x 12 + the Center trickle
  });

  it("gives the available wells to a colony of 8 with seven farms", () => {
    const state = workplace(8, 7, 3, 75);
    expect(waterWorkerReserve(state)).toBe(1); // ceil(8 / 10)
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 7, wells: 1, posts: 8 });
    expect(waterProductionPerTick(state)).toBe(10);
    expect(foodProductionPerTick(state)).toBe(85); // 7 farms x 12 + the Center trickle
  });

  it("serves everybody at population 6 with three wells", () => {
    const state = workplace(6, 5, 3, 80);
    assignJobs(state);
    // ceil(6 / 10) = 1 well covers everybody, so the other hands go to farms.
    expect(staffed(state)).toEqual({ farms: 5, wells: 1, posts: 6 });
    expect(waterProductionPerTick(state)).toBe(10);
    expect(foodProductionPerTick(state)).toBe(61); // 5 farms x 12 + the Center trickle
  });

  it("never reserves for a disabled well", () => {
    const state = workplace(8, 7, 3, 75);
    const well = Object.values(state.buildings).find((b) => b.type === "well");
    if (!well) throw new Error("expected a well");
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: well.id, active: false }));
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 7, wells: 1, posts: 8 });
    expect(waterProductionPerTick(state)).toBe(10);
  });

  it("never reserves for a well without road access", () => {
    const state = workplace(8, 7, 0, 75);
    // Wells placed away from every road: ineligible, so the reserve has no post
    // to claim even though the need would ask for four.
    const roads = allRoadCells(state.roads);
    let placed = 0;
    for (let y = 0; y < state.world.height && placed < 2; y++) {
      for (let x = 0; x < state.world.width && placed < 2; x++) {
        const key = cellKey(x, y);
        if (state.world.blockedCells[key] || roads.has(key)) continue;
        if (Object.values(state.buildings).some((b) => b.x === x && b.y === y)) continue;
        const neighbours: Array<[number, number]> = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        const nextToRoad = neighbours.some(([dx, dy]) => roads.has(cellKey(x + dx, y + dy)));
        if (nextToRoad) continue;
        mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x, y }));
        placed += 1;
      }
    }
    stepTicks(state, 2); // operational, still roadless
    // Step167 P2: the houses sleep five at this age, so the land would admit a
    // ninth mouth during these ticks. The subject is the RESERVE, so the colony
    // is pinned to the size the expectation below names.
    state.population = 8;
    state.waterPressure = 75; // the two ticks drank the opening stock
    updateWaterReserveLatch(state); // grave band: the reserve is armed
    expect(waterWorkerReserve(state)).toBe(1); // ceil(8 / 10)
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 7, wells: 0, posts: 7 });
    expect(waterProductionPerTick(state)).toBe(0);
  });

  it("bounds the reserve by the workers available", () => {
    const state = workplace(2, 2, 3, 75);
    expect(waterWorkerReserve(state)).toBe(1); // ceil(2 / 10)
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 1, wells: 1, posts: 2 });
    expect(waterProductionPerTick(state)).toBe(10);
  });

  it("leaves the farm-first order untouched below 75", () => {
    const state = workplace(8, 7, 3, 74);
    expect(waterWorkerReserve(state)).toBe(0);
    assignJobs(state);
    // exactly Step079's behaviour: all seven farms first, the eighth worker
    // reaches the first well — 10 water for 8 colonists.
    expect(staffed(state)).toEqual({ farms: 7, wells: 1, posts: 8 });
    expect(waterProductionPerTick(state)).toBe(10);
    expect(foodProductionPerTick(state)).toBe(85); // 7 farms x 12 + the Center trickle
  });

  it("never lets the reserve starve the colony it is serving", () => {
    // the identity Step080 relies on: ceil(pop/2) wells + ceil((pop-1)/2) farms
    for (const population of [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16]) {
      const state = workplace(population, population, population, 75);
      assignJobs(state);
      expect(waterProductionPerTick(state)).toBeGreaterThanOrEqual(population);
      expect(foodProductionPerTick(state)).toBeGreaterThanOrEqual(population);
    }
  });

  it("staffs wells beyond the reserve when nothing else needs the workers", () => {
    const state = workplace(4, 0, 6, 75);
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 0, wells: 4, posts: 4 });
    expect(waterProductionPerTick(state)).toBe(40);
  });

  it("puts a reactivated well back into the reserve on the next assignment", () => {
    const state = workplace(8, 7, 3, 75);
    const well = Object.values(state.buildings).find((b) => b.type === "well");
    if (!well) throw new Error("expected a well");
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: well.id, active: false }));
    assignJobs(state);
    expect(staffed(state).wells).toBe(1);

    mustOk(applyCommand(state, { kind: "setBuildingActive", id: well.id, active: true }));
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 7, wells: 1, posts: 8 });
    expect(waterProductionPerTick(state)).toBe(10);
  });

  // --- Step082b: the latch that makes the release monotone ----------------

  /** Which buildings are staffed, as a stable signature. */
  function assignment(state: GameState): string {
    return Object.values(state.buildings)
      .filter((b) => b.staffed)
      .map((b) => `${b.type}@${b.x},${b.y}`)
      .sort()
      .join(" ");
  }

  it("arms in the grave band and holds while the ordinary order stays severe", () => {
    // Step167-bis: un puits sert dix bouches, donc la famine d'eau ordinaire
    // demande une colonie plus large que le parc de puits. Pop 24, 23 fermes,
    // 3 puits : l'ordre ordinaire ne sert que 10 bouches (42 %, sévère).
    const state = workplace(24, 23, 3, 75);
    state.resources.water = 12; // a full cistern is a buffer, not a capability
    updateWaterReserveLatch(state);
    expect(state.waterReserveLatched).toBe(true);
    expect(ordinaryWaterCapacity(state)).toBe(10);
    state.waterPressure = 40; // the gauge has fallen, the capacity has not moved
    updateWaterReserveLatch(state);
    expect(state.waterReserveLatched).toBe(true);
    expect(waterWorkerReserve(state)).toBe(3); // ceil(24 / 10)
  });

  it("releases only once the ordinary order serves at least 75 %", () => {
    const state = workplace(10, 5, 5, 75); // the ordinary order serves everybody
    updateWaterReserveLatch(state);
    expect(state.waterReserveLatched).toBe(true); // the grave band arms first
    state.waterPressure = 74; // the fall below the band is what releases
    updateWaterReserveLatch(state);
    expect(state.waterReserveLatched).toBe(false);
    expect(waterWorkerReserve(state)).toBe(0);
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 5, wells: 5, posts: 10 });
  });

  it("never arms below the grave band", () => {
    const state = workplace(10, 7, 5, 74);
    updateWaterReserveLatch(state);
    expect(state.waterReserveLatched).toBe(false);
    expect(waterWorkerReserve(state)).toBe(0);
    assignJobs(state);
    expect(staffed(state)).toEqual({ farms: 7, wells: 3, posts: 10 });
  });

  it("removes the 74/75 oscillation: one assignment, then a monotone recovery", () => {
    // Step167-bis: un puits sert dix bouches. Pour que le piège existe encore,
    // la colonie doit donc en compter plus de dix : pop 18, 17 fermes, 3 puits.
    // L'ordre ordinaire assoit les fermes d'abord et ne laisse qu'un puits
    // (10 eau pour 18 bouches, 56 % — pénurie grave, la jauge monte dans la
    // bande). La réserve s'arme (ceil(18/10) = 2 puits), les puits passent
    // devant une ferme, la couverture est pleine — et Step081 la relâchait,
    // re-louant le cycle. Le loquet la garde.
    const state = workplace(18, 17, 3, 74);
    state.resources.water = 0;
    // Step167 P2: the fixture's houses sleep far more than eighteen mouths, so
    // the land would admit colonists and move the assignment under test. Three
    // top-rung houses sleep exactly eighteen, which freezes growth at the size
    // the reserve serves WITHOUT inventing a rule (age 3: 6 beds a house).
    state.age = 3;
    for (const id of Object.keys(state.buildings)) {
      if (state.buildings[id]?.type !== "residence") continue;
      delete state.buildings[id];
    }
    for (let i = 0; i < 3; i++) {
      const spot = freeCell(state);
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: spot.x, y: spot.y }));
    }
    for (const building of Object.values(state.buildings)) {
      if (building.type !== "residence") continue;
      building.status = "operational";
      building.constructionTicksLeft = 0;
    }
    // Step169 : à l'âge 3 le confort entre dans la satisfaction (un parc actif
    // pour dix habitants). Sans parc, la colonie vise 0 % et perd un colon au
    // bout de 90 ticks — un fait d'une autre règle que la réserve d'eau que ce
    // test mesure. Deux parcs couvrent dix-huit bouches.
    for (let i = 0; i < 2; i++) {
      const spot = freeCell(state);
      const id = `park-fixture-${String(i)}`;
      const park = createBuilding(id, "park", spot.x, spot.y);
      park.status = "operational";
      park.constructionTicksLeft = 0;
      state.buildings[id] = park;
    }
    state.population = 18;
    let changes = 0;
    let previous = assignment(state);
    let peak = state.waterPressure;
    // Step167 P2: the two top-rung houses the fixture now uses arm the reserve a
    // couple of ticks later than the old twelve one-bed houses did, so the run
    // is given the extra ticks to reach the same monotone recovery.
    for (let i = 0; i < 260; i++) {
      stepTicks(state, 1);
      peak = Math.max(peak, state.waterPressure);
      const now = assignment(state);
      if (now !== previous) {
        changes += 1;
        previous = now;
      }
    }
    expect(peak).toBeGreaterThanOrEqual(WATER_PRESSURE_GRAVE_THRESHOLD);
    expect(changes).toBe(1);
    // The gauge has left the grave band and stays there. A two-point residue is
    // the LIGHT band of the tick the run ends on (the fixture's wells serve 12
    // for 12 mouths, but the lean season cuts the harvest this tick) — not the
    // 74/75 oscillation this test exists to prevent, which `changes` pins.
    expect(state.waterPressure).toBeLessThanOrEqual(2);
    expect(state.population).toBe(18);
    expect(staffed(state)).toEqual({ farms: 16, wells: 2, posts: 18 });
    expect(waterProductionPerTick(state)).toBe(20);
    expect(foodProductionPerTick(state)).toBe(193); // 16 farms x 12 + the Center trickle
  });

});

describe("save v22 (Step082b latch)", () => {
  it("round-trips the latch exactly", () => {
    const state = stockedState(CONFIG);
    state.waterReserveLatched = true;
    expect(parseSaveString(saveToString(state)).waterReserveLatched).toBe(true);
    state.waterReserveLatched = false;
    expect(parseSaveString(saveToString(state)).waterReserveLatched).toBe(false);
  });

  it("migrates a v21 save: armed in the grave band, unarmed below it", () => {
    const state = stockedState(CONFIG);
    const legacy: Record<string, unknown> = { ...serialize(state), formatVersion: 21 };
    delete legacy.waterReserveLatched;
    expect(parseSave({ ...legacy, waterPressure: 75 }).waterReserveLatched).toBe(true);
    expect(parseSave({ ...legacy, waterPressure: 74 }).waterReserveLatched).toBe(false);
  });

  it("rejects a latch that is not a boolean", () => {
    const doc: Record<string, unknown> = {
      ...serialize(stockedState(CONFIG)),
      waterReserveLatched: 1,
    };
    expect(() => parseSave(doc)).toThrow();
  });
});
