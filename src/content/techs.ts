/**
 * Technology catalog (docs/game/07-PROGRESSION.md §5-6): a small selection
 * with system effects (never flat +% on everything). Effects are additive
 * per researched tech; the domain reads them via techLevel().
 */

export type TechEffect =
  | "farmFood"
  | "wellWater"
  | "quarryStone"
  | "workshopCommerce"
  | "logisticsRadius";

interface TechDefinition {
  id: string;
  displayName: string;
  /** Money price. Zero for every Age-1 technology: money does not exist yet. */
  cost: number;
  /**
   * Timber price (2026-12-04, owner: « l'argent n'existe pas à l'âge de
   * pierre »). Age 1 buys knowledge with work: a seed selection is a bundle of
   * felled wood, not a purse. Age 2+ keeps the treasury.
   */
  woodCost: number;
  /** Minimum age required to research. */
  age: number;
  /**
   * Technologie préalable (2026-12-11). Un identifiant, pas un nom : la loi lit
   * `hasTech`, le panneau affiche le nom du catalogue. Le prérequis rend l'ordre
   * des recherches significatif sans ajouter une monnaie de plus.
   *
   * Le catalogue reste petit et les branches courtes : culture → irrigation →
   * blé d'hiver d'un côté, maçonnerie → mines profondes de l'autre, brouette →
   * routes pavées. Une techno d'un âge antérieur peut être achetée plus tard
   * (son âge est un minimum, pas une fenêtre).
   */
  requires?: string;
  effect: TechEffect;
  /**
   * false = prototype kept in the file but OUT of the shipped catalogue: the
   * player is never offered it and `applyResearchTech` refuses to sell it.
   * The effect still applies to a save that already carries the tech (levels
   * are read from `researchedTechs`, not from this flag), so an unshipped
   * lever stays measurable without re-opening the shipped list.
   * Default: shipped.
   */
  shipped?: boolean;
}

export const TECH_DEFINITIONS: Record<string, TechDefinition> = {
  cropRotation: {
    id: "cropRotation",
    displayName: "Rotation des cultures",
    // Age 1 is moneyless: 10 wood is five ticks of one camp.
    cost: 0,
    woodCost: 10,
    age: 1,
    effect: "farmFood",
  },
  /**
   * Option C of docs/rebalance/v0.1/GAME-DESIGN-INDUSTRY-BEFORE-13.md §4: the
   * well was the ONLY survival post with no productivity lever while the farm
   * had three. One extra water per staffed well turns the survival staffing
   * need from ceil(N/2) wells into ceil(N/3).
   *
   * OUT OF THE SHIPPED CATALOGUE — D1, decided 2026-11-19
   * (docs/rebalance/v0.1/decisions/D1-option-c.md): the definition stays in
   * this file so the measurements it produced remain reproducible, but the
   * player is never offered it and `applyResearchTech` refuses to sell it
   * until the well build policy (D2) and the money sinks (D4) are settled.
   * Bringing it back is one flag, and the price (+1/tick for 50) is still the
   * open question it was when it was measured.
   */
  wellShafts: {
    id: "wellShafts",
    displayName: "Puits à galerie",
    cost: 0,
    woodCost: 10,
    age: 1,
    effect: "wellWater",
    shipped: false,
  },
  masonry: {
    id: "masonry",
    displayName: "Maçonnerie",
    cost: 0,
    woodCost: 10,
    age: 1,
    effect: "quarryStone",
  },
  tradeRoutes: {
    id: "tradeRoutes",
    displayName: "Routes commerciales",
    // Step154 lot 2 : cette technologie paye en ARGENT (+1 commerce par
    // atelier connecté), et l'argent n'existe qu'à partir de l'âge 2. La
    // garder à l'âge 1 en faisait le prix le plus cher de l'âge pour un effet
    // mesuré nul (`commercePerTick` rend 0 sans monnaie). Elle passe donc à
    // l'âge 2, où elle est une découverte parmi les autres — et elle y est
    // payée comme elles, en pièces : garder son prix de 12 bois à l'âge 2 la
    // rendait IMPOSSIBLE (mesuré : 7 technologies sur 8 au tick 1500, le banc
    // avait 102 787 $ et 2 bois). 150 est le prix des trois autres levers de
    // l'âge 2.
    cost: 150,
    woodCost: 0,
    age: 2,
    effect: "workshopCommerce",
  },
  irrigation: {
    id: "irrigation",
    displayName: "Irrigation",
    cost: 150,
    woodCost: 0,
    age: 2,
    // On n'irrigue pas des cultures qu'on n'a pas appris à faire tourner.
    requires: "cropRotation",
    effect: "farmFood",
  },
  deepMining: {
    id: "deepMining",
    displayName: "Mines profondes",
    cost: 150,
    woodCost: 0,
    age: 2,
    requires: "masonry",
    effect: "quarryStone",
  },
  wheelbarrow: {
    id: "wheelbarrow",
    displayName: "Brouette",
    cost: 150,
    woodCost: 0,
    age: 2,
    // Step050 L3b: transport technology — widens the logistics free radius.
    effect: "logisticsRadius",
  },
  // Step070 — what money is FOR in the late game. The colony that reaches Age 3
  // holds thousands and has nothing left to buy: buildings need free cells and
  // planks, and the map runs out before the treasury does (measured on the
  // self-play line: 5 424 at tick 1500 with 51 buildings and no purchase left).
  // These two are priced in money alone, so the surplus buys capability instead
  // of sitting there, and both answer the lean season: one gets more out of the
  // land the colony already works, the other moves goods further without a
  // penalty.
  cobbledRoads: {
    id: "cobbledRoads",
    displayName: "Routes pavées",
    cost: 800,
    woodCost: 0,
    age: 3,
    requires: "wheelbarrow",
    effect: "logisticsRadius",
  },
  winterWheat: {
    id: "winterWheat",
    displayName: "Blé d'hiver",
    cost: 1200,
    woodCost: 0,
    age: 3,
    requires: "irrigation",
    effect: "farmFood",
  },
};
