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
  /**
   * Technology that must be researched before this building can be placed
   * (Step179). A plain id, never an import: the catalog has no business
   * knowing the tech file, and the placement law reads both. The palette keeps
   * the card visible and prints the technology's name as the lock, because a
   * card that disappears teaches nothing.
   */
  requiresTech?: string;
}

/**
 * Les bâtiments qu'une technologie ouvre (Step179). Index inverse de
 * `requiresTech`, dans le fichier qui porte le champ : le panneau Technologie
 * affiche « Débloque : Entrepôt » depuis cette lecture, jamais depuis une
 * liste écrite à la main qui mentirait au premier ajout.
 */
export function buildingsRequiringTech(techId: string): BuildingType[] {
  return (Object.keys(BUILDING_DEFINITIONS) as BuildingType[]).filter(
    (type) => BUILDING_DEFINITIONS[type].requiresTech === techId,
  );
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
    // LA PIERRE DU PUITS (propriétaire, 2026-12-10 : « la pierre devrait servir
    // par exemple à la construction du puits, c'est plus logique »). Un puits est
    // un trou qu'il faut HABILLER : sans paroi, la terre s'effondre et l'eau se
    // trouble. C'est le seul client DURABLE de la pierre — un puits par dix
    // bouches — là où l'entrepôt s'achète une fois. 2 pierre = un tick de
    // carrière ; aucune boucle : la carrière se paie en bois, jamais en eau.
    // Maçonnerie de l'âge 2 : voir `STONE_FROM_AGE_2` (mesure du même jour).
    stoneCost: 1,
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
    // Step169 (propriétaire, 2026-12-09) : GRATUIT. C'est la seule construction
    // à prix nul du catalogue, et c'est le sens de l'âge 1 : couper est le
    // premier geste, donc il ne peut jamais être refusé. Un camp payé laissait
    // une colonie sans bois dépendre du seul filet du Centre (1/tick),
    // c'est-à-dire attendre ; l'âge doit commencer par un geste, pas par une
    // attente.
    woodCost: 0,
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
    // Âge 2 (propriétaire, 2026-12-10 : « l'entrepôt par exemple n'est qu'un
    // tas à l'âge de pierre »). À l'âge de pierre on empile au sol, on ne tient
    // pas un stock. Ce qui élargit un grenier, c'est du bois scié et de la
    // pierre taillée, et les deux n'existent qu'à l'âge 2 : cette porte ne fait
    // donc que dire tout haut ce que le prix disait déjà tout bas — un joueur
    // de l'âge 1 voyait un bouton qu'il ne pouvait jamais payer.
    requiredAge: 2,
    // Step179 : la première carte qu'une technologie OUVRE. Le verrou de la
    // carrière avait été mesuré d'abord, et il abîmait les trois lignes de
    // référence (deux gardes d'ordre de construction à égalité exacte ne
    // l'étaient plus) : l'entrepôt est le bon client. Il est le premier
    // bâtiment lourd, payé en PIERRE taillée, et Maçonnerie est déjà la 2e
    // techno de l'âge 1 — un joueur qui l'a achetée ne voit aucune différence ;
    // un joueur qui l'a sautée lit « Maçonnerie » sur la carte au lieu d'un
    // bouton qui refuse sans dire pourquoi.
    requiresTech: "masonry",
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
