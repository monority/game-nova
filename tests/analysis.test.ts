import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { addWater } from "@/domain/resource/resource.js";
import { consumeWater, waterProductionPerTick } from "@/domain/production/production.js";
import { getResourceSummaries, getAlerts } from "@/application/queries/analysis.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { stockedState, mustOk, stripToAnchor, freeCell } from "./helpers.js";
import { WEAR_INTERVAL_TICKS } from "@/domain/building/tools.js";

const CONFIG = { seed: "analysis-test", width: 16, height: 16 };

function freshState(): GameState {
  return stockedState(CONFIG);
}

/** Matured farm + residence + road; pop 1 staffs the farm. */
function fedColony(): GameState {
  const state = freshState();
  stripToAnchor(state);
  state.population = 0;
  state.resources.money = 300;
  state.resources.water = 4;
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(0, 0)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 1, y: 0 }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: 2, y: 0 }));
  stepTicks(state, 3);
  return state;
}

/** Mothball the only farm: 1 trickle produced, 2 colonists eating → −1/tick. */
function drainingColony(): GameState {
  const state = fedColony();
  state.population = 2;
  state.resources.food = 10;
  const farmId = Object.keys(state.buildings).find((k) => state.buildings[k]?.type === "farm");
  if (!farmId) throw new Error("farm missing");
  mustOk(applyCommand(state, { kind: "setBuildingActive", id: farmId, active: false }));
  // Step101: no spoilage while the colony was empty, so the carried fraction
  // left over from the admission ticks is not this fixture's subject — clear
  // it so the one step is exactly "one trickle, two eaters".
  state.foodSpoilCarry = 0;
  // Step169: admission reads the satisfaction gauge, not the harvest, so a
  // free bed would add a third mouth and change the balance this test reads.
  // The air gate freezes growth without touching food.
  state.pollution = 100;
  stepTicks(state, 1); // stock 9, balance −1
  return state;
}

function wellColony(water: number): GameState {
  const state = fedColony();
  state.population = 2;
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(4, 0)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: 3, y: 0 }));
  stepTicks(state, 3); // well staffed and operational: 2 water/tick
  state.resources.water = water;
  return state;
}

/**
 * Every rule that can speak at once, speaking: 2 colonists, a farm, two camps
 * whose forest is gone, a dry cistern under a drought, air at the gate and a
 * bill two ticks away. Two readings come out of it (see the order test),
 * because the countdown and the storage line are the two halves of one
 * question and cannot both be true at the same time.
 */
function strainedColony(): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.population = 2;
  state.resources.money = 300;
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(0, 0), cellKey(4, 0)] }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 1, y: 0 }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "lumberCamp", x: 3, y: 0 }));
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "lumberCamp", x: 5, y: 0 }));
  // A second farm no road reaches and one camp short of a hand: the two
  // workforce defects the stream reports, and the only rule that speaks after
  // the air rules.
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 8, y: 8 }));
  stepTicks(state, 4);
  state.age = 3;
  state.wearEnabled = true;
  state.tick = WEAR_INTERVAL_TICKS - 2;
  state.resources.tools = 0;
  state.resources.money = 0;
  state.resources.water = 0;
  state.waterPressure = 25;
  state.pollution = 80;
  // Step169: the gauge glides (2 points per tick), so four ticks of a village
  // with no bed would leave it at 92 %, not in the precarious band. The fixture
  // states the reading it wants to test — every rule speaking at once.
  state.satisfaction = 0;
  state.events = [{ kind: "drought", ticksLeft: 4 }];
  return state;
}

/**
 * The order of the stream is behaviour (Step098): the cockpit renders the
 * lines in the order it receives them, and before the rules moved into
 * `queries/alerts/*` that order WAS the order of the statements in
 * `analysis.ts`. Now `getAlerts` is the only place it is written, so it is the
 * only place a reordering can happen without a rule's own test turning red.
 *
 * The reading is the rule that produced a line, never the sentence: copy and
 * numbers may move, the sequence may not.
 */
const RULE_OF: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(Sécheresse|Routes commerciales fermées|Récolte abondante) :/, "events"],
  [/^Nourriture : /, "food countdown"],
  [/^Eau : /, "water served"],
  [/^Pression d'eau : /, "water pressure"],
  [/^Grenier plein/, "food storage"],
  [/^Grenier : /, "food spoilage"],
  [/^Réserve de nourriture : /, "food reserve"],
  [/^Bois : /, "wood"],
  [/^Outils : /, "tool bill"],
  [/^Citerne pleine/, "water storage"],
  [/^(Trésorerie|Budget) : /, "money"],
  [/^Environnement : /, "environment"],
  [/^Croissance bloquée : /, "growth gate"],
  [/^Postes : /, "workforce"],
  // Step167 P3: the mood speaks last, after the causes that lower it.
  [/^Village mécontent/, "satisfaction"],
];

function ruleOf(message: string): string {
  for (const [pattern, rule] of RULE_OF) if (pattern.test(message)) return rule;
  throw new Error(`no rule for the alert line: ${message}`);
}

describe("resource summaries", () => {
  it("negative balance: countdown to depletion, and the trickle still counts", () => {
    const s = getResourceSummaries(drainingColony());
    expect(s.food).toMatchObject({
      productionPerTick: 1,
      consumptionPerTick: 2,
      balancePerTick: -1,
      stock: 9,
      // Step067: the countdown walks the conservation law forward (with the
      // fraction carried from the previous ticks) instead of a linear
      // stock / (−net) division, so the granary empties sooner than 9 / 1.
      // Step101: the fixture clears the carry, so the walk starts from 0.
      // Step167-bis : à 0,2 %/tick, la perte de conservation ne raccourcit
      // plus le décompte d'un tick — 9 unités, 8 ticks de déficit.
      ticksRemaining: 9,
    });
  });

  it("water consumption reflects the colony need, not the served amount (F12)", () => {
    const state = fedColony();
    state.population = 2;
    state.resources.water = 1; // only 1 of 2 can be served
    const s = getResourceSummaries(state);
    expect(s.water).toMatchObject({
      consumptionPerTick: 2,
      balancePerTick: -2,
      stock: 1,
      ticksRemaining: 0,
    });
    // the served amount stays the shortage signal in the alert
    expect(getAlerts(state)).toContainEqual({
      severity: "warning",
      message: "Eau : 1/2 colons servis",
    });
  });

});

describe("alerts (states, not instructions)", () => {
  it("keeps the water alert equal to the service the tick really delivers (Step063)", () => {
    for (const water of [0, 1, 2, 3, 4, 7]) {
      const state = wellColony(water);
      const warned = getAlerts(state).some((a) => a.message.startsWith("Eau :"));
      const probe = wellColony(water);
      addWater(probe.resources, waterProductionPerTick(probe)); // phase 2
      const served = consumeWater(probe); // phase 5
      expect(warned, `water ${water}`).toBe(served < probe.population);
      expect(served, `water ${water}`).toBe(
        Math.min(water + waterProductionPerTick(probe), probe.population),
      );
    }
    // a well that covers the need leaves no shortage line, even with a low stock
    const covered = wellColony(1);
    expect(covered.resources.water).toBeLessThan(covered.population);
    expect(getAlerts(covered).some((a) => a.message.startsWith("Eau :"))).toBe(false);
  });

  it("warns when the treasury is frozen at 0 with a negative net, and stays silent otherwise", () => {
    const state = fedColony();
    // L'entretien n'existe qu'à l'âge 3 (propriétaire, 2026-12-05) : sans lui,
    // une colonie d'âge 2 a toujours un net positif et l'alerte ne parle jamais.
    state.age = 3;
    // residences are upkeep-exempt (Step021): wells make upkeep bite. The
    // age-3 house also pays its quality tax (1 + 2, Step167 P2), so three
    // wells are needed to run a standing deficit: 3 taxes − 4 upkeep = −1.
    for (const x of [4, 6, 8]) {
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x, y: 0 }));
    }
    stepTicks(state, 2); // wells operational: upkeep farm + wells = 4
    // Step167-bis : la colonie du fixture a grandi pendant les deux ticks de
    // chantier (les maisons dorment quatre) ; le sujet est la trésorerie, donc
    // la taille qu'elle lit est fixée.
    state.population = 1;
    state.resources.water = 100;
    state.resources.money = 0;
    // pop 1: revenue 1, maintenance 2 → net −1
    expect(getAlerts(state)).toContainEqual({
      severity: "warning",
      message: "Trésorerie : gelée à 0 · net -1/tick",
    });

    // Step073: above 0 the same standing deficit is stated as information, so
    // the player sees it before the wall instead of only at 0.
    state.resources.money = 50;
    expect(getAlerts(state)).toContainEqual({
      severity: "info",
      message: "Budget : net -1/tick avant commerce",
    });
    expect(getAlerts(state)).not.toContainEqual(
      expect.objectContaining({ severity: "warning", message: expect.stringContaining("Trésorerie") }),
    );
  });

  it("reports degraded air as information until quality drops under the admission gate", () => {
    const state = fedColony();
    // quality = POLLUTION_MAX - pollution: 40 is under the alert threshold
    // (50) but above MIN_QUALITY_FOR_ADMISSION, so it is a nuisance, not a
    // fault; 20 is the gate itself failing and must warn.
    state.pollution = 60;
    expect(getAlerts(state)).toContainEqual({
      severity: "info",
      message: "Environnement : qualité 40 · pollution 60",
    });

    state.pollution = 80;
    expect(getAlerts(state)).toContainEqual({
      severity: "warning",
      message: "Environnement : qualité 20 · pollution 80",
    });
  });

  it("Step083: warns with a countdown while an air surplus is still closing the gate", () => {
    const state = freshState();
    // The surplus is BUILT here since Step151: the opening ships no workshop any
    // more (Age 1 is the stone age), so its park would otherwise absorb nothing
    // and the colony would have no air flow to count down. Two shops against one
    // park put the flow at net 0 — the gate is not closing while the park stands.
    const first = freeCell(state);
    const second = freeCell(state, new Set([cellKey(first.x, first.y)]));
    for (const spot of [first, second]) {
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "workshop", x: spot.x, y: spot.y }));
    }
    stepTicks(state, 3);
    expect(getAlerts(state).some((a) => a.message.startsWith("Environnement : l'air ferme"))).toBe(false);

    // Mothballing it to save 1/tick upkeep reopens a +2/tick flow. Before
    // Step083 the cockpit stayed silent for the ~37 ticks it takes the gate to
    // shut, which made the park's role invisible until the damage was done.
    const parkId = Object.values(state.buildings).find((b) => b.type === "park")?.id;
    if (!parkId) throw new Error("park missing");
    mustOk(applyCommand(state, { kind: "setBuildingActive", id: parkId, active: false }));
    expect(getAlerts(state)).toContainEqual({
      severity: "warning",
      message: expect.stringMatching(/^Environnement : l'air ferme l'admission dans 3[0-9] ticks \(net \+2\/tick\)$/),
    });
  });

  it("reports a full granary as information, never a warning", () => {
    const state = freshState();
    stripToAnchor(state);
    state.population = 0; // no consumption: the colony trickle is a surplus
    stepTicks(state, 1);
    state.resources.food = foodCapacity(state);
    // Since Step067 conservation frees headroom every tick, so a pinned
    // granary is a reachable steady state of a healthy colony. Ranked as a
    // warning, it turned the cockpit verdict `critical` for 331 of 400 ticks
    // on a colony that was healthy by every other measure.
    expect(getAlerts(state)).toContainEqual({
      severity: "info",
      message: `Grenier plein (${foodCapacity(state)}/${foodCapacity(state)})`,
    });
  });

  it("renders the lines in the order the cockpit receives them (Step098 split)", () => {
    const full = strainedColony();
    full.resources.food = foodCapacity(full);
    expect(getAlerts(full).map((alert) => ruleOf(alert.message))).toEqual([
      "events",
      "water served",
      "water pressure",
      "food storage",
      "food spoilage",
      "wood",
      "tool bill",
      "money",
      "environment",
      "workforce",
      "workforce",
      "satisfaction",
    ]);

    // Mothballing the farm turns the full granary into a draining one: the
    // countdown takes the storage line's slot, and the money line falls away
    // with the upkeep. The freed hand fills the last camp, so the workforce
    // rule keeps a single line (access) and every other line keeps its place.
    const draining = strainedColony();
    const farm = Object.values(draining.buildings).find((building) => building.type === "farm");
    if (!farm) throw new Error("farm missing");
    mustOk(applyCommand(draining, { kind: "setBuildingActive", id: farm.id, active: false }));
    draining.resources.food = 10;
    expect(getAlerts(draining).map((alert) => ruleOf(alert.message))).toEqual([
      "events",
      "food countdown",
      "water served",
      "water pressure",
      "wood",
      "tool bill",
      "money",
      "environment",
      "workforce",
      "satisfaction",
    ]);

    // Two rules stay out of both readings and are covered by their own tests
    // instead: the reserve line (a population whose 5-tick target outgrows the
    // granary) and the water storage line (a surplus the wells of this colony
    // do not produce). Their place is declared in `getAlerts` all the same.
  });

});

