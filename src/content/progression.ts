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
  | "stock"
  | "satisfaction";

export interface MilestoneDefinition {
  id: string;
  label: string;
  dimension: MilestoneDimension;
  threshold: number;
  /** Optional building-type filter (counts only matching active buildings). */
  buildingType?: BuildingType;
  /** Required by the `stock` dimension: which stored good the age asks for. */
  resource?: "food" | "water" | "wood" | "stone" | "planks";
  /**
   * Required by the `satisfaction` dimension (Step167 P4): how many ticks the
   * reading must HOLD at the threshold before the row turns. A percentage read
   * on one tick is a photograph; an age door asks that the village can stay in
   * the band, which is what `state.satisfactionPalierTicks` counts.
   */
  ticks?: number;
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
    // Step167 P4 (propriétaire, 2026-12-08) : la porte de l'âge 1 demande ce
    // que le village VIDE doit devenir — vingt habitants, et un palier de
    // satisfaction tenu assez longtemps pour que ce ne soit pas une
    // photographie. Les quatre jalons de Step154 (14 habitants, 24 bâtiments,
    // grenier 100, 2 technologies) mesuraient le plateau D2 de vingt-deux
    // bâtiments livrés ; mesuré sur la carte vide du jeu (24 × 24, 240 bois),
    // le village atteint 56 bouches à 100 % de satisfaction au tick 90 et ne
    // tient JAMAIS un grenier de 100 — il mange 56/tick. La porte du grenier
    // n'était pas difficile, elle était impossible : c'est le cas que P5
    // annonçait ("si le gouverneur ne peut pas y arriver, c'est la porte qui
    // est fausse").
    //
    // Les seuils 70 et 85 sont les planchers des paliers `correct` et
    // `prospere` ; `progression.test` les compare à `satisfactionPalier`, pour
    // que la porte ne puisse pas dériver de la barre qu'elle lit.
    { id: "pop20", label: "20 habitants", dimension: "population", threshold: 20 },
    {
      id: "satCorrect",
      label: "Satisfaction 70 % tenue 30 ticks",
      dimension: "satisfaction",
      threshold: 70,
      ticks: 30,
    },
    // Step179 L5 : une technologie dans la porte. L'âge 1 en propose deux à
    // 10 bois ; en payer UNE est un choix (culture ou pierre), pas une corvée.
    // Mesure du banc `ai-age1` avant/après : voir docs/roadmap/Step179.
    { id: "tech1", label: "1 technologie", dimension: "techs", threshold: 1 },
  ],
  2: [
    { id: "pop50", label: "50 habitants", dimension: "population", threshold: 50 },
    {
      id: "satProspere",
      label: "Satisfaction 85 % tenue 60 ticks",
      dimension: "satisfaction",
      threshold: 85,
      ticks: 60,
    },
    // Step179 L5 : deux technologies dans la porte. L'âge 2 en propose quatre à
    // 150 $ ; en payer deux donne un emploi à l'argent avant la porte.
    { id: "tech2", label: "2 technologies", dimension: "techs", threshold: 2 },
  ],
  // Step035: Age-3 prosperity, thresholds from the measured sustained
  // endgame (pop24, 56 buildings, stable from t400). The set today is
  // people / granary / footprint / housing slots: no treasury (Step070 — an
  // age cannot be bought), no techs (Step179 L5 — Ages 1 and 2 already ask
  // for one and two technologies, so a third row would measure nothing new),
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
