/**
 * Building catalog — content, not rules (docs/CODE-STRUCTURE.md §6).
 * Costs are materials first (D3, 2026-11-20): housing and production buildings
 * are paid in materials, heavy buildings add stone, and money pays
 * infrastructure and civic buildings only. Material costs stay alongside the
 * unchanged contract: 2-tick construction, capacity-1 workplaces, capacity-1
 * residences, Workshop placement costs 1 Water.
 *
 * AGE 1 IS THE STONE AGE (owner, 2026-12-04: « le fait d'avoir une usine n'a pas
 * de sens, l'âge 1 devrait être l'âge de pierre »). The primitive age builds
 * from WOOD and STONE, never from planks: a plank is sawn timber, and it needs
 * the workshop, which therefore cannot exist yet. `woodCost` is the Age-1
 * currency the catalog was missing — before it, every light building cost 1
 * plank, so the workshop was the colony's only way to grow and the day-0
 * colony had to be GIVEN two workshops and 12 planks to escape the loop. The
 * loop is gone: a house is felled, not sawn.
 *
 * Planks keep a consumer (the warehouse, and anything added later), so the
 * workshop still pays for itself on the day it unlocks.
 */

export type BuildingType =
  | "residence"
  | "gatheringHut"
  | "farm"
  | "well"
  | "workshop"
  | "lumberCamp"
  | "quarry"
  | "park"
  | "warehouse"
  | "colonyCenter";

interface BuildingDefinition {
  type: BuildingType;
  displayName: string;
  /**
   * The name when a count says it is more than one (Step157). Prose that puts
   * a number in front of a name cannot use the singular: "2 Workshop" reads
   * as a typo, and an English plural is not always `+s` (Quarry, Colony
   * Center). The catalog owns both forms so a new building cannot ship with a
   * name that only works at count 1.
   */
  displayNamePlural: string;
  constructionTicks: number;
  moneyCost: number;
  /**
   * One-off WOOD cost (Age 1, 2026-12-04). The primitive age pays in felled
   * timber: a staffed camp yields 2/tick, so a house is two ticks of one camp.
   */
  woodCost: number;
  /** One-off plank cost (physical materials, Step006; Age 2 and up). */
  plankCost: number;
  /**
   * One-off stone cost (heavy buildings, D3 2026-11-20). The quarry is never
   * charged stone: it is the only producer, so charging it would be a loop.
   */
  stoneCost: number;
  /** One-off water consumed on placement. */
  waterCost: number;
  /** Workplace job slots (staffing requires a road connection). */
  jobCapacity: number;
  /** Housing slots (admission gating lives in the population slice). */
  housingCapacity: number;
  /** Minimum age required to place this building (default 1). */
  requiredAge?: number;
}

export const BUILDING_DEFINITIONS: Record<BuildingType, BuildingDefinition> = {
  residence: {
    type: "residence",
    displayName: "Maison",
    displayNamePlural: "Maisons",
    constructionTicks: 2,
    // Housing is built from timber, never from money (D3).
    moneyCost: 0,
    woodCost: 3,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 0,
    housingCapacity: 1,
  },
  farm: {
    type: "farm",
    displayName: "Ferme",
    displayNamePlural: "Fermes",
    constructionTicks: 2,
    moneyCost: 0,
    woodCost: 3,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  /**
   * The Stone Age's first food post (Step152, owner 2026-12-04): a hut on a
   * foraging ground. Same law as the lumber camp — one hand, a finite adjacent
   * deposit, 2/tick — but it feeds people instead of building them.
   *
   * Deliberately WORSE than a farm per hand (2 against 3) and not renewable by
   * itself: gathering is what a band does before it has agriculture, so the hut
   * must be cheap (2 wood) and temporary, and the farm must be the answer.
   */
  gatheringHut: {
    type: "gatheringHut",
    displayName: "Hutte de cueillette",
    displayNamePlural: "Huttes de cueillette",
    constructionTicks: 2,
    moneyCost: 0,
    woodCost: 2,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  well: {
    type: "well",
    displayName: "Puits",
    displayNamePlural: "Puits",
    constructionTicks: 2,
    // Infrastructure, paid in TIMBER since 2026-12-04: money does not exist in
    // Age 1, and a well is the colony's first growth purchase. It was paid in
    // money beforehand for a different reason (D3): a plank-priced well made
    // water depend on planks while planks depend on water — measured deadlock
    // at t=450. Timber has no such loop: the camp is on the board from tick 0.
    moneyCost: 0,
    woodCost: 5,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  workshop: {
    type: "workshop",
    displayName: "Atelier",
    displayNamePlural: "Ateliers",
    constructionTicks: 2,
    // Age 2: sawing is not a stone-age act. It is built from timber and
    // masonry, NEVER from planks — it is the only plank source, so a plank
    // price would be a closed loop at the door.
    requiredAge: 2,
    moneyCost: 0,
    woodCost: 6,
    // Transformation costs more than extraction: stone for the frame and
    // 1 Water for the work.
    plankCost: 0,
    stoneCost: 2,
    waterCost: 1,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  lumberCamp: {
    type: "lumberCamp",
    displayName: "Camp de bûcherons",
    displayNamePlural: "Camps de bûcherons",
    constructionTicks: 2,
    moneyCost: 0,
    woodCost: 2,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  quarry: {
    type: "quarry",
    displayName: "Carrière",
    displayNamePlural: "Carrières",
    constructionTicks: 2,
    moneyCost: 0,
    // The bootstrap building: felled timber only, never stone (it is the only
    // stone producer) and never planks (it comes before the workshop).
    woodCost: 8,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    jobCapacity: 1,
    housingCapacity: 0,
  },
  colonyCenter: {
    type: "colonyCenter",
    displayName: "Centre de colonie",
    displayNamePlural: "Centres de colonie",
    constructionTicks: 2,
    // Day-0 anchor, never player-placed.
    moneyCost: 0,
    woodCost: 0,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    // NOT a workplace by contract: primitive collection is unstaffed.
    jobCapacity: 0,
    housingCapacity: 0,
  },
  park: {
    type: "park",
    displayName: "Parc",
    displayNamePlural: "Parcs",
    constructionTicks: 2,
    // Civic, and moneyless like the rest of Age 1: a tended grove of stakes.
    moneyCost: 0,
    woodCost: 4,
    plankCost: 0,
    stoneCost: 0,
    waterCost: 0,
    // absorbs pollution (environment system, Step014)
    jobCapacity: 0,
    housingCapacity: 0,
  },
  warehouse: {
    type: "warehouse",
    displayName: "Entrepôt",
    displayNamePlural: "Entrepôts",
    constructionTicks: 2,
    moneyCost: 0,
    // industry-gated storage (Step031): expanding past the colony base
    // requires sawn planks, so storage competes with construction — and, since
    // the workshop is Age 2, it is the Age-1 colony's first reason to want one.
    woodCost: 0,
    plankCost: 2,
    // The first heavy building: it is where stone starts being spent (D3).
    stoneCost: 8,
    waterCost: 0,
    // passive capacity, no jobs.
    jobCapacity: 0,
    housingCapacity: 0,
  },
};

/**
 * Age-2 currency sweep (owner, 2026-12-05 : « à l'âge 2, les planches doivent
 * servir »). The stone age pays its light buildings in felled timber, because
 * sawn planks need the workshop and the workshop does not exist yet. From Age 2
 * the SAME buildings are bought in planks: the workshop finally has a customer
 * for its output, and a colony that ran out of trees can still grow with the
 * stock it sawed.
 *
 * Deliberately NOT swept:
 * - the workshop, which PRODUCES planks — a plank price would be a closed loop
 *   at the door (and it would let a workshop-less colony pay for one);
 * - the quarry, the only stone producer, kept on timber so stone never depends
 *   on itself;
 * - the warehouse, already priced in planks + stone since Age 2.
 * The rate is 1 plank per wood of the Age-1 price: a workshop batch turns 2
 * wood into 2 planks, so the two currencies trade at par.
 *
 * Step154 lot 3 (2026-12-05) tried to exempt the well and the gathering hut
 * from this sweep, so that the answer to thirst would not be gated behind the
 * workshop. Measured on the new economy it is a loss: the growing line sits at
 * WOOD 0-1 (the workshops eat it) while planks accumulate in the hundreds, so
 * a well paid in timber becomes unaffordable where a well paid in planks was
 * not — huit gardes self-play sont tombées. The deadlock it was meant
 * to answer is real but it is a wood problem now, not a plank problem; the
 * sweep stays whole until the wood chain is the subject of a pass.
 */
const PLANKS_AT_AGE_2: readonly BuildingType[] = [
  "residence",
  "farm",
  "gatheringHut",
  "lumberCamp",
  "well",
  "park",
];

/**
 * What a building costs in raw materials FOR THE GIVEN AGE. Single source of
 * truth: placement validation, the command's deduction and the palette label
 * all read it, so a price can no longer be checked in one currency and charged
 * in another.
 */
export function buildingMaterialCost(
  type: BuildingType,
  age: number,
): { wood: number; planks: number } {
  const definition = BUILDING_DEFINITIONS[type];
  if (age >= 2 && PLANKS_AT_AGE_2.includes(type)) {
    return { wood: 0, planks: definition.woodCost };
  }
  return { wood: definition.woodCost, planks: definition.plankCost };
}

/**
 * What one road cell costs, from Age 3 on.
 *
 * Age 1 lays trampled paths for nothing: money does not exist before Age 2
 * (owner, 2026-12-04). Age 2 lays them for nothing too (owner, 2026-12-05 :
 * « les routes seront dispo plus tard pour améliorer la vitesse mais en âge
 * simple ce n'est pas nécessaire ») : la route de base est un CHEMIN, pas un
 * ouvrage, et elle est de toute façon obligatoire pour staffer un atelier — la
 * facturer à l'âge où la colonie arrive sans un sou la privait de tout moyen
 * de construire. Ce qui s'achète plus tard, c'est la route qui améliore la
 * vitesse (pavés, `cobbledRoads`), pas le sentier.
 */
export const ROAD_MONEY_COST_PER_CELL = 5;

/** L'âge à partir duquel une cellule de route se paie. */
const ROAD_PRICE_START_AGE = 3;

export function roadMoneyCostPerCell(state: { age: number }): number {
  return state.age >= ROAD_PRICE_START_AGE ? ROAD_MONEY_COST_PER_CELL : 0;
}

/**
 * Residence levels — the colony's spine (Step104, owner decision 2026-11-24:
 * "la pierre doit être un matériau de construction" and a single progress
 * object).
 *
 * Everything the colony extracts can now be spent on the same question: how
 * many people does one house sleep? Level 1 is the shipped house; level 2 is
 * masonry, so it is the first real consumer of stone; level 3 is fitted with
 * workshop tools. Each level adds one housing slot, which is what the
 * population phase admits colonists against (`housingCapacity`), so the
 * materials chain — planks, then stone, then tools — is the growth path.
 *
 * Costs are content, not rules: changing a price here changes the game and
 * nothing else. They are sized on the measured yields (a staffed workshop makes
 * 2 planks/tick, a staffed quarry 2 stone/tick), i.e. one upgrade is a handful
 * of ticks of one building, never a stockpile target.
 */
export interface ResidenceLevelDefinition {
  level: number;
  /** Colonists this house sleeps at that level. */
  housing: number;
  /** Age required to buy the upgrade (`0` for the level every house starts at). */
  requiredAge: number;
  plankCost: number;
  stoneCost: number;
  toolCost: number;
}

export const RESIDENCE_LEVELS: readonly ResidenceLevelDefinition[] = [
  { level: 1, housing: 1, requiredAge: 1, plankCost: 0, stoneCost: 0, toolCost: 0 },
  // Both rungs are paid in the material of their tier, never in planks.
  //
  // That is a coherence rule, not a taste: a new house costs 3 wood in Age 1
  // (3 planks from Age 2) for one slot, so an upgrade priced in planks would
  // be strictly worse than simply sprawling — more expensive for the same
  // bed. The ladder would then be a trap dressed as progress. Stone and tools
  // are made by buildings the light prices already bought (the quarry costs 8
  // wood, the workshop 6 wood + 2 stone), so the chain still starts at wood:
  // what changes is that a slot is bought with labour and masonry instead of
  // another plot of land.
  // The stone step is open from Age 1 (the owner's rule: stone is a
  // construction material, it cannot wait for an age).
  { level: 2, housing: 2, requiredAge: 1, plankCost: 0, stoneCost: 4, toolCost: 0 },
  // The tool step competes with the wear reserve, the trade-off old houses
  // never posed: tools are the workshop's other output, and every workplace
  // spends them.
  { level: 3, housing: 3, requiredAge: 3, plankCost: 0, stoneCost: 6, toolCost: 2 },
];

/** The level a house is built at, and the last one it can reach. */
export const RESIDENCE_STARTING_LEVEL = 1;
export function maxResidenceLevel(): number {
  return RESIDENCE_LEVELS.length;
}

/** The definition for a level, or undefined when the level does not exist. */
export function residenceLevelDefinition(
  level: number,
): ResidenceLevelDefinition | undefined {
  return RESIDENCE_LEVELS.find((definition) => definition.level === level);
}
