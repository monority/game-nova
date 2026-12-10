import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { SEASON_LENGTH_TICKS } from "@/content/seasons.js";
import { stepSimulation, emptyTickFlows } from "@/domain/simulation/tick.js";
import {
  burnHeatingWood,
  carrierCount,
  deliverWood,
  heatingDemand,
  heatingWarmth,
  houseChestCapacity,
} from "@/domain/building/heating.js";
import { satisfactionPercent } from "@/domain/population/satisfaction.js";
import { createRoad } from "@/domain/road/road.js";
import { cellKey } from "@/domain/shared/cells.js";
import { HOUSE_CHEST_WOOD_BY_AGE, WOOD_PER_CARRIER_PER_TICK } from "@/content/heating.js";
import { stripToAnchor } from "./helpers.js";

/**
 * Le chauffage par maison (Step176) : le coffre, les porteurs, le feu, la
 * chaleur. Le feu ne prend QUE dans le coffre de la maison qu'il chauffe — la
 * pile de la colonie n'est plus un radiateur.
 */

const WINTER_TICK = SEASON_LENGTH_TICKS * 3;
/** Premier tick de l'automne : la saison du portage. */
const AUTUMN_TICK = SEASON_LENGTH_TICKS * 2;
/** Ticks entre deux bûches d'une même maison (4 au taux d'hiver 0,25). */
const PERIOD = 4;
/** Le coffre du premier âge, lu du contenu (jamais recopié). */
const CHEST_AGE1 = HOUSE_CHEST_WOOD_BY_AGE[0] ?? 0;

interface ColonyOptions {
  /** Relier les maisons au réseau de routes (défaut vrai). */
  reach?: boolean;
  /** Bûches déjà dans chaque coffre. */
  chest?: number;
  population?: number;
}

function colony(houses: number, wood: number, tick = 0, options: ColonyOptions = {}): GameState {
  const state = createInitialState(SHIPPED_WORLD_CONFIG);
  stripToAnchor(state);
  state.tick = tick;
  state.resources.wood = wood;
  state.population = options.population ?? 70;
  for (let i = 0; i < houses; i++) {
    state.buildings[`house-${i}`] = {
      id: `house-${i}`,
      type: "residence",
      x: 5 + i,
      y: 10,
      status: "operational",
      constructionTicksLeft: 0,
      staffed: false,
      active: true,
      level: 1,
      wood: options.chest ?? 0,
    };
  }
  if (options.reach !== false && houses > 0) {
    const cells = Array.from({ length: houses }, (_, i) => cellKey(5 + i, 11));
    state.roads["road-1"] = createRoad("road-1", cells);
  }
  return state;
}

describe("le coffre d'une maison", () => {
  it("grandit avec l'âge, et s'arrête au dernier palier", () => {
    const state = colony(1, 0);
    state.age = 1;
    expect(houseChestCapacity(state)).toBe(HOUSE_CHEST_WOOD_BY_AGE[0]);
    state.age = 2;
    expect(houseChestCapacity(state)).toBe(HOUSE_CHEST_WOOD_BY_AGE[1]);
    state.age = 3;
    expect(houseChestCapacity(state)).toBe(HOUSE_CHEST_WOOD_BY_AGE[2]);
    state.age = 9;
    expect(houseChestCapacity(state)).toBe(
      HOUSE_CHEST_WOOD_BY_AGE[HOUSE_CHEST_WOOD_BY_AGE.length - 1],
    );
  });

  it("tient un hiver entier au premier âge", () => {
    const state = colony(1, 0);
    state.age = 1;
    // 30 ticks d'hiver × 0,25 bûche = 7,5 : huit bûches, un coffre plein.
    expect(houseChestCapacity(state)).toBeGreaterThanOrEqual(SEASON_LENGTH_TICKS / PERIOD);
  });
});

describe("les porteurs", () => {
  it("ne détache personne quand tous les coffres sont pleins", () => {
    const state = colony(4, 100, 0, { chest: HOUSE_CHEST_WOOD_BY_AGE[0] });
    expect(carrierCount(state)).toBe(0);
    const delivery = deliverWood(state);
    expect(delivery).toEqual({ carriers: 0, delivered: 0, houses: 0 });
  });

  it("ne détache personne quand la pile est vide", () => {
    const state = colony(4, 0);
    expect(carrierCount(state)).toBe(0);
  });

  it("ne sort la charrette qu'en automne", () => {
    // Hors automne, rien ne menace la réserve : aucun bras n'est détourné.
    // Un coffre plein (8) tient l'hiver entier, donc l'hiver n'a pas besoin
    // d'un porteur — c'est l'automne qui rentre le bois (mesuré : la ligne
    // d'âge 1 garde sa production pour les planches pendant tout l'hiver).
    expect(carrierCount(colony(8, 100, 0))).toBe(0);
    expect(carrierCount(colony(8, 100, AUTUMN_TICK))).toBe(2);
    expect(carrierCount(colony(8, 100, WINTER_TICK))).toBe(0);
  });

  it("ne prend jamais le bras d'un poste qui en a besoin", () => {
    // Dix bouches, dix postes à pourvoir : aucun bras libre, donc personne ne
    // pousse la charrette — les habitants travaillent (Step176).
    const state = colony(4, 100, AUTUMN_TICK, { population: 10 });
    for (let i = 0; i < 10; i++) {
      state.buildings[`farm-${i}`] = {
        id: `farm-${i}`,
        type: "farm",
        x: 5 + i,
        y: 12,
        status: "operational",
        constructionTicksLeft: 0,
        staffed: false,
        active: true,
        level: 1,
        wood: 0,
      };
    }
    state.roads["road-farms"] = createRoad(
      "road-farms",
      Array.from({ length: 10 }, (_, i) => cellKey(5 + i, 13)),
    );
    expect(carrierCount(state)).toBe(0);
  });

  it("suit le bâti : un porteur pour quatre maisons", () => {
    const state = colony(8, 100, AUTUMN_TICK);
    expect(carrierCount(state)).toBe(2);
  });

  it("ne prend jamais plus d'un sixième des mains", () => {
    const state = colony(20, 100, AUTUMN_TICK, { population: 12 });
    // need = ceil(20 / 4) = 5, mains = floor(12 / 6) = 2.
    expect(carrierCount(state)).toBe(2);
  });

  it("laisse au moins un porteur à une petite colonie", () => {
    const state = colony(1, 10, AUTUMN_TICK, { population: 5 });
    expect(carrierCount(state)).toBe(1);
  });
});

describe("la livraison", () => {
  it("verse la pile dans les coffres, du plus vide au plus plein", () => {
    const state = colony(3, 100, AUTUMN_TICK, { chest: 0 });
    state.buildings["house-2"]!.wood = 5;
    const delivery = deliverWood(state);
    expect(delivery.carriers).toBe(1);
    // 4 bûches pour le porteur : les deux coffres vides d'abord, à égalité
    // d'ordre canonique.
    expect(state.buildings["house-0"]!.wood).toBe(WOOD_PER_CARRIER_PER_TICK);
    expect(state.buildings["house-1"]!.wood).toBe(0);
    expect(state.buildings["house-2"]!.wood).toBe(5);
    expect(state.resources.wood).toBe(100 - WOOD_PER_CARRIER_PER_TICK);
  });

  it("ne crée ni ne détruit de bois", () => {
    const state = colony(3, 100, AUTUMN_TICK, { chest: 2 });
    const before = state.resources.wood + 3 * 2;
    deliverWood(state);
    const after =
      state.resources.wood +
      ["house-0", "house-1", "house-2"].reduce((sum, id) => sum + state.buildings[id]!.wood, 0);
    expect(after).toBe(before);
  });

  it("borne chaque coffre à sa capacité", () => {
    const state = colony(1, 100, AUTUMN_TICK, { chest: CHEST_AGE1 - 1 });
    deliverWood(state);
    expect(state.buildings["house-0"]!.wood).toBe(CHEST_AGE1);
  });

  it("ne sert pas une maison hors du réseau de routes", () => {
    const isolated = colony(2, 100, AUTUMN_TICK, { reach: false });
    const delivery = deliverWood(isolated);
    expect(delivery.delivered).toBe(0);
    expect(isolated.buildings["house-0"]!.wood).toBe(0);
  });
});

describe("le feu de chaque maison", () => {
  it("n'allume aucun feu hors hiver", () => {
    const state = colony(10, 60, 0, { chest: 8 });
    expect(heatingDemand(state)).toBe(0);
    const burn = burnHeatingWood(state);
    expect(burn).toEqual({ houses: 10, demand: 0, burned: 0, warmth: null });
    expect(state.buildings["house-0"]!.wood).toBe(8);
  });

  it("n'allume aucun feu quand il n'y a aucune maison", () => {
    const state = colony(0, 50, WINTER_TICK);
    expect(heatingDemand(state)).toBe(0);
    expect(burnHeatingWood(state)).toEqual({ houses: 0, demand: 0, burned: 0, warmth: null });
    expect(state.resources.wood).toBe(50);
  });

  it("brûle une bûche par maison à son tour, dans SON coffre", () => {
    const state = colony(10, 100, WINTER_TICK, { chest: 5 });
    const demand = heatingDemand(state);
    // Le rang décale la phase : un quart des maisons brûle chaque tick, à un
    // près selon l'alignement du tick.
    expect(demand).toBeGreaterThanOrEqual(Math.floor(10 / PERIOD));
    expect(demand).toBeLessThanOrEqual(Math.ceil(10 / PERIOD));
    const burn = burnHeatingWood(state);
    expect(burn.burned).toBe(demand);
    const total = ["house-0", "house-1", "house-2", "house-3", "house-4", "house-5", "house-6", "house-7", "house-8", "house-9"]
      .reduce((sum, id) => sum + state.buildings[id]!.wood, 0);
    expect(total).toBe(5 * 10 - demand);
    expect(state.resources.wood).toBe(100);
  });

  it("laisse froide la maison au coffre vide, et chaude sa voisine", () => {
    // Tick 92 : c'est le tour de la maison de rang 0, et elle n'a rien à brûler.
    const state = colony(4, 100, WINTER_TICK + 2, { chest: 5 });
    state.buildings["house-0"]!.wood = 0;
    const burn = burnHeatingWood(state);
    // La maison 0 ne peut pas brûler : sa demande reste dans `demand`.
    expect(burn.demand).toBeGreaterThan(burn.burned);
    expect(burn.warmth).toBeLessThan(1);
  });

  it("ignore les maisons au repos ou en chantier", () => {
    const state = colony(8, 0, WINTER_TICK, { chest: 5 });
    state.buildings["house-0"]!.active = false;
    state.buildings["house-1"]!.status = "underConstruction";
    const burn = burnHeatingWood(state);
    expect(burn.houses).toBe(6);
    expect(burn.demand).toBeLessThanOrEqual(2);
  });
});

describe("la chaleur et la satisfaction", () => {
  it("ne lit aucune chaleur hors hiver", () => {
    const state = colony(4, 0, 0, { chest: 8 });
    expect(heatingWarmth(state)).toBeNull();
  });

  it("donne un bonus quand toutes les maisons ont du bois", () => {
    const state = colony(1, 0, WINTER_TICK, { chest: 4 });
    state.population = 2;
    const warm = satisfactionPercent(state, 1, 1);
    state.buildings["house-0"]!.wood = 0;
    const cold = satisfactionPercent(state, 1, 1);
    expect(heatingWarmth(state)).toBe(0);
    expect(warm).toBeGreaterThan(cold);
  });

  it("ne punit jamais une maison froide : la cible est celle de l'été", () => {
    // Même colonie, même récolte, deux saisons : une maison froide en hiver
    // vaut exactement ce que vaut la même maison en été. Le bonus manque, il
    // ne se retire pas.
    const summer = colony(1, 0, 0, { chest: 0 });
    summer.population = 2;
    const winter = colony(1, 0, WINTER_TICK, { chest: 0 });
    winter.population = 2;
    expect(satisfactionPercent(winter, 1, 1)).toBe(satisfactionPercent(summer, 1, 1));
  });
});

describe("la livraison et le feu sont des phases du tick", () => {
  it("livre en automne, et le compte dans les flux", () => {
    const state = colony(4, 100, AUTUMN_TICK - 1, { chest: 2 });
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    expect(state.tick).toBe(AUTUMN_TICK);
    expect(flows.woodDelivered).toBe(WOOD_PER_CARRIER_PER_TICK);
    // L'automne ne chauffe pas : le bois rentre, il ne brûle pas encore.
    expect(flows.woodBurned).toBe(0);
  });

  it("brûle en hiver ce que l'automne a rentré", () => {
    const state = colony(4, 100, WINTER_TICK - 1, { chest: 4 });
    const flows = emptyTickFlows();
    stepSimulation(state, flows);
    expect(state.tick).toBe(WINTER_TICK);
    // Plus de porteur en hiver : le foyer vit sur son coffre.
    expect(flows.woodDelivered).toBe(0);
    expect(flows.woodBurned).toBe(heatingDemand(state));
  });
});
