import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { SEASON_LENGTH_TICKS, SEASONS } from "@/content/seasons.js";
import { stepSimulation, emptyTickFlows } from "@/domain/simulation/tick.js";
import {
  burnHeatingWood,
  heatingDemand,
  HEATING_MAX_STOCK_SHARE,
  type HeatingBurn,
} from "@/domain/building/heating.js";
import { satisfactionPercent } from "@/domain/population/satisfaction.js";
import { stripToAnchor } from "./helpers.js";

/**
 * Le chauffage au bois (Step173) : la saison décide, la maison paie. Aucun de
 * ces cas ne touche à la jauge de satisfaction — c'est la règle : le feu coûte
 * du bois, il ne punit pas.
 */

const WINTER_TICK = SEASON_LENGTH_TICKS * 3;
/** Le taux livré, lu dans la saison : un rééquilibrage ne casse pas le test. */
const WINTER_RATE = SEASONS.find((season) => season.id === "winter")!.heatingWoodPerHousePerTick;

function colony(houses: number, wood: number, tick = 0): GameState {
  const state = createInitialState(SHIPPED_WORLD_CONFIG);
  stripToAnchor(state);
  state.tick = tick;
  state.resources.wood = wood;
  for (let i = 0; i < houses; i++) {
    state.buildings[`house-${i}`] = {
      id: `house-${i}`,
      type: "residence",
      x: i,
      y: 20,
      status: "operational",
      constructionTicksLeft: 0,
      staffed: false,
      active: true,
      level: 1,
    };
  }
  return state;
}

describe("le chauffage lit la saison", () => {
  it("n'allume aucun feu quand il n'y a aucune maison", () => {
    const state = colony(0, 50);
    expect(heatingDemand(state)).toBe(0);
    const burn: HeatingBurn = burnHeatingWood(state);
    expect(burn).toEqual({ houses: 0, demand: 0, burned: 0, warmth: null });
    expect(state.resources.wood).toBe(50);
  });

  it("n'allume aucun feu hors hiver, et laisse l'ouverture intacte", () => {
    // Mesuré : un quart de bûche par maison dès t1 brûlait la clairière de 60
    // bois du Centre avant que le camp soit staffé, et la colonie ne montait
    // plus. Le bois de l'ouverture n'est pas un chauffage.
    const state = colony(10, 60);
    expect(heatingDemand(state)).toBe(0);
    const burn = burnHeatingWood(state);
    expect(burn.warmth).toBeNull();
    expect(state.resources.wood).toBe(60);
  });

  it("brûle le taux de la saison, en bûches entières, sur le surplus seul", () => {
    const state = colony(10, 100, WINTER_TICK);
    expect(heatingDemand(state)).toBe(Math.floor(10 * WINTER_RATE));
    const burn = burnHeatingWood(state);
    expect(burn.burned).toBe(Math.floor(10 * WINTER_RATE));
    expect(burn.warmth).toBe(1);
    expect(state.resources.wood).toBe(100 - Math.floor(10 * WINTER_RATE));
  });

  it("ne mange jamais plus de la moitié de la pile", () => {
    // Step175 : la borne est une PART, pas un prix par maison. Mesuré (D2 et
    // village, 400 ticks) : la réserve de 3 bois par maison (42 pour 14
    // maisons) laissait la colonie sous la borne à 90 ticks d'hiver sur 90 —
    // le feu ne brûlait jamais. Une part s'allume à toute richesse.
    const state = colony(10, 3, WINTER_TICK);
    const burn = burnHeatingWood(state);
    expect(burn.burned).toBe(Math.floor(3 * HEATING_MAX_STOCK_SHARE));
    expect(state.resources.wood).toBeGreaterThanOrEqual(2);
  });

  it("ne prend jamais plus que sa part, et le dit par la part couverte", () => {
    const state = colony(10, 40, WINTER_TICK);
    const burn = burnHeatingWood(state);
    const demand = Math.floor(10 * WINTER_RATE);
    const burnable = Math.floor(40 * HEATING_MAX_STOCK_SHARE);
    expect(burn.burned).toBe(Math.min(demand, burnable));
    expect(burn.warmth).toBeCloseTo(burn.burned / demand, 6);
    expect(state.resources.wood).toBe(40 - burn.burned);
    // La moitié restante est toujours là après le feu.
    expect(state.resources.wood).toBeGreaterThanOrEqual(20);
  });

  it("ignore les maisons au repos ou en chantier", () => {
    const state = colony(8, 20, WINTER_TICK);
    state.buildings["house-0"]!.active = false;
    state.buildings["house-1"]!.status = "underConstruction";
    expect(heatingDemand(state)).toBe(Math.floor(6 * WINTER_RATE));
  });
});

describe("le feu ne punit pas", () => {
  it("ne touche ni la population, ni les lits, ni la jauge", () => {
    const state = colony(10, 0, WINTER_TICK);
    const before = {
      population: state.population,
      beds: Object.keys(state.buildings).length,
      money: state.resources.money,
      satisfaction: state.satisfaction,
      target: satisfactionPercent(state, state.population, state.population),
    };
    burnHeatingWood(state);
    expect(state.population).toBe(before.population);
    expect(Object.keys(state.buildings)).toHaveLength(before.beds);
    expect(state.resources.money).toBe(before.money);
    expect(state.satisfaction).toBe(before.satisfaction);
    expect(satisfactionPercent(state, state.population, state.population)).toBe(before.target);
  });

  it("laisse le bois de la construction à la construction quand il en manque", () => {
    // La conséquence est économique, pas morale : un stock vide ne donne aucun
    // feu, et le bois reste aux planches et aux maisons.
    const state = colony(10, 0, WINTER_TICK);
    const burn = burnHeatingWood(state);
    expect(burn.burned).toBe(0);
    expect(burn.warmth).toBe(0);
    expect(state.resources.wood).toBe(0);
  });
});

describe("le chauffage est une phase du tick", () => {
  it("prélève le bois et le compte dans les flux", () => {
    const state = colony(8, 100, WINTER_TICK - 1);
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    expect(state.tick).toBe(WINTER_TICK);
    expect(flows.woodBurned).toBe(Math.floor(8 * WINTER_RATE));
    expect(state.resources.wood).toBe(100 - Math.floor(8 * WINTER_RATE));
  });
});
