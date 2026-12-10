import { BUILDING_DEFINITIONS, type BuildingType } from "./buildings.js";

/**
 * What a building costs, PER AGE (split out of `buildings.ts` on 2026-12-10:
 * that file had reached its 300-line ceiling, and the prices are a different
 * question from the catalog anyway — the catalog says what a building IS, this
 * file says what it COSTS today).
 *
 * One contract, three readers: placement validation, the command's deduction
 * and the palette label all read these two functions, never the raw fields, so
 * a price can no longer be checked in one currency and charged in another.
 */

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

/** Wood and planks a building takes at the given age. */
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
 * Les bâtiments dont la PIERRE est une maçonnerie de l'âge 2 et plus : le puits
 * (propriétaire, 2026-12-10 : « la pierre devrait servir par exemple à la
 * construction du puits, c'est plus logique. Puits = en général avec la
 * pierre »). Un puits est un trou qu'il faut HABILLER : sans paroi, la terre
 * s'effondre et l'eau se trouble. C'est le seul client DURABLE de la pierre —
 * un puits par dix bouches — là où l'entrepôt s'achète une fois.
 *
 * Pourquoi l'âge 2, mesuré deux fois le même jour :
 * - pierre à TOUS les âges : la ligne de référence perd des bouches (345 → 340,
 *   et 195 à 2 pierres) et **cinq gardes relationnelles tombent à l'égalité**
 *   (`tests/selfplay.test.ts` : la carrière devient le goulot commun, les
 *   postures cessent de se distinguer). Une garde qui compare deux postures ne
 *   doit pas être réécrite en égalité : c'est la règle qu'on refuse.
 * - pierre depuis l'âge 2 : `tests/selfplay.test.ts` **16/16 avec ses pins
 *   inchangés**, `tests/heureux` d'âge 1 intact.
 * Le plateau du banc y est aussi pour quelque chose, et il a été corrigé le
 * même jour : il ne portait que 60 pierres en tout (`SELFPLAY_CONFIG`), contre
 * six gisements de 300 sur la carte livrée — le trente-cinquième puits n'était
 * plus payable et 5 bouches restaient sans eau. Ce n'était pas la règle, c'était
 * la réserve du harnais.
 *
 * La raison de jeu tient debout toute seule : à l'âge de pierre on creuse un
 * trou et on l'étançonne en bois, faute de maçon ; l'âge 2 apporte le bois scié
 * ET la pierre taillée, donc le puits reçoit son habillage en même temps que le
 * reste du bâti passe aux planches.
 */
const STONE_FROM_AGE_2: readonly BuildingType[] = ["well"];

/** Stone a building takes at the given age (same contract as above). */
export function buildingStoneCost(type: BuildingType, age: number): number {
  if (age < 2 && STONE_FROM_AGE_2.includes(type)) return 0;
  return BUILDING_DEFINITIONS[type].stoneCost;
}
