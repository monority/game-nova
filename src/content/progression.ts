/**
 * Age + milestone content (docs/game/07-PROGRESSION.md): milestones are
 * evaluated from canonical facts (§13 — explainable: what is required,
 * current progress, what remains). Transition is player-triggered once
 * every milestone of the current age is done (§4 player agency).
 */

import type { BuildingType } from "./buildings.js";

export type MilestoneDimension =
  | "population"
  | "buildings"
  | "housing"
  | "treasury"
  | "techs"
  | "stock";

export interface MilestoneDefinition {
  id: string;
  label: string;
  dimension: MilestoneDimension;
  threshold: number;
  /** Optional building-type filter (counts only matching active buildings). */
  buildingType?: BuildingType;
  /** Required by the `stock` dimension: which stored good the age asks for. */
  resource?: "food" | "water" | "wood" | "stone" | "planks";
}

export const STARTING_AGE = 1;

/**
 * The last age with content (Step153). Derived from the milestone table, never
 * written twice: an age exists when it has a milestone set, so adding Age 4
 * later is one entry here, not a second constant to keep in sync. The
 * `advanceAge` command and the panel both read it, so the player can no longer
 * walk into an age the game has nothing to say about (the audit's "Advance to
 * Age 4" button).
 */
export function maxAge(): number {
  return Math.max(...Object.keys(AGE_MILESTONES).map(Number));
}

export const AGE_NAMES: Record<number, string> = {
  1: "Âge de la Fondation",
  2: "Âge de l'Expansion",
  3: "Âge de la Prospérité",
};

/**
 * Milestones per age. Advancing requires ALL of the current age's set.
 *
 * Step070: the treasury thresholds are gone. Money is the currency you BUILD
 * with — asking a player to sit on 600 of it was asking them to stop playing
 * for a while, and it said nothing about the colony. An age is now entered on
 * people and on a granary that actually holds: the same question the season
 * asks every winter, measured at the moment the player chooses to move on.
 * The `treasury` dimension stays supported (it is a canonical fact) but no age
 * gates on it, so no age can be bought.
 */
export const AGE_MILESTONES: Record<number, MilestoneDefinition[]> = {
  1: [
    // Step154 lot 2 : la porte de pierre demandait huit habitants, huit
    // bâtiments, trente nourritures et trois technologies — trois conditions
    // déjà vraies à l'ouverture (dix colons, vingt-deux bâtiments, soixante
    // nourritures), donc l'âge ne tenait qu'à une course au bois. La porte
    // demande maintenant ce que l'âge de pierre doit PRODUIRE : doubler le
    // hameau (14 habitants), un vrai village (24 bâtiments), un grenier qui
    // passe la saison maigre (100) et deux découvertes sur les trois du
    // catalogue — la troisième, `tradeRoutes`, attend l'âge 2, où l'argent
    // existe et où son effet (+1 commerce par atelier connecté) mord enfin.
    //
    // Le seuil du grenier est mesuré, pas rond : cent unités est ce que cinq
    // fermes (le compte que la porte demande à 14 bouches) tiennent à
    // l'équilibre d'HIVER — `(21 × 0,95 − 14) / 0,05 = 119` — là où 120
    // frôlait ce plafond et se refermait dès la première saison maigre
    // (mesuré : `far` plafonne à 113 avec sept fermes, porte jamais franchie
    // en 400 ticks). Un seuil que la loi de conservation ne peut pas tenir en
    // hiver n'est pas une porte, c'est un piège.
    { id: "pop14", label: "Population 14", dimension: "population", threshold: 14 },
    { id: "bld24", label: "24 bâtiments opérationnels", dimension: "buildings", threshold: 24 },
    { id: "food100", label: "Nourriture 100", dimension: "stock", threshold: 100, resource: "food" },
    { id: "tech2", label: "2 technologies recherchées", dimension: "techs", threshold: 2 },
  ],
  2: [
    { id: "pop15", label: "Population 15", dimension: "population", threshold: 15 },
    { id: "bld14", label: "14 bâtiments opérationnels", dimension: "buildings", threshold: 14 },
    // Step070/071: the gate must sit UNDER the lean season's trough, not on it.
    // A granary of 180-240 peaks at 169 and bottoms at 120 at pop 24, and the
    // smaller Age-2 colony bottoms around 83 — a 90-unit gate passed or failed
    // depending on which tick the player looked (measured: 83 at the moment the
    // run asked, having held 120 the month before).
    // Step076: 60 was challenged as "true at boot, false a tick later" — the
    // D2 opening holds exactly 60. Measured, it is not knife-edge in play: with
    // its five farms the opening settles at 23 food (production 11 against 10
    // eaten and ~1.5 spoiled per tick), with six at 72, with seven at 122. So
    // the gate asks ONE extra farm, and any threshold between 24 and 71 asks
    // the very same farm — lowering it to 45 would remove no work, only move
    // the tick at which the row turns red again. 60 is kept, mid-range.
    { id: "food60", label: "Nourriture 60", dimension: "stock", threshold: 60, resource: "food" },
    { id: "tech5", label: "5 technologies recherchées", dimension: "techs", threshold: 5 },
    // Step065: the market milestone went with the market itself. Age 2 is
    // again the four Step021 dimensions (pop / buildings / food / techs).
  ],
  // Step035: Age-3 prosperity, thresholds from the measured sustained
  // endgame (pop24, 56 buildings, stable from t400). The set today is
  // people / granary / footprint / housing slots: no treasury (Step070 — an
  // age cannot be bought), no techs (all five are already required by Age 2),
  // no warehouse (plank-starved endgames cannot guarantee it), and no
  // workshop count (Step070 — the measured endgame has none to spare). The
  // housing row replaced a house count in Step104; see its own comment.
  3: [
    { id: "pop20", label: "Population 20", dimension: "population", threshold: 20 },
    // A full base granary: the proof that the colony can carry itself through
    // a lean season without a warehouse bailing it out.
    { id: "food75", label: "Nourriture 75", dimension: "stock", threshold: 75, resource: "food" },
    { id: "bld30", label: "30 bâtiments opérationnels", dimension: "buildings", threshold: 30 },
    // Step104: this row used to count HOUSES (`20 residences`, a buildings
    // dimension with a residence filter), which said "twenty footprints" only
    // because a house held one colonist. The residence ladder makes that read
    // the wrong thing: a colony that upgrades instead of sprawling has fewer
    // houses for the same people, and the gate would punish the very path the
    // owner asked for. The question the age actually asks — "do you house
    // twenty people?" — is now measured on the slots themselves, threshold
    // unchanged, so a level-1 colony passes at exactly the same moment it did
    // before.
    { id: "housing20", label: "20 couchages", dimension: "housing", threshold: 20 },
    // Step070 dropped the THREE-WORKSHOP gate. Once colonists work the farms
    // and the wells first (they are what a lean season threatens), a workshop
    // only opens when the colony has workers to spare, and the measured
    // self-play endgame — 24 colonists, 8 farms, 13 wells, granary 203, no
    // famine — has none: the gate asked for the one thing the colony could
    // afford to leave shut. Commerce is still how money is made; it is no
    // longer a condition for entering the age.
  ],
};
