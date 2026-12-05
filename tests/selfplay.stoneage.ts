import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import {
  BUILDING_DEFINITIONS,
  buildingMaterialCost,
  type BuildingType,
} from "@/content/buildings.js";
import { foodPerFarm } from "@/domain/production/production.js";
import { groundInReach } from "@/domain/production/gathering.js";
import { moneyExists } from "@/domain/economy/economy.js";

/**
 * La politique du joueur de PIERRE (Step153, P3) — quatre règles, un fichier.
 *
 * Elles existent parce que l'économie a changé de monnaie : jusqu'à Step150 la
 * progression se payait en argent, que les impôts fournissaient tout seuls ;
 * depuis Step151 elle se paie en BOIS, qu'il faut aller couper avec une main
 * qu'on n'a pas. Le gouverneur de l'ère des fermes n'avait donc aucune de ces
 * quatre règles, et mesurait une colonie qui dépensait tout puis s'arrêtait.
 *
 * Rien ici ne touche `src/` : ce sont des gestes de joueur (épargner, poser un
 * camp, mettre une hutte au repos), exécutés par les mêmes commandes que le
 * clavier du joueur.
 */

/** Fermes que la loi réclame pour nourrir `population` bouches. */
export function farmsNeeded(state: GameState, population: number): number {
  return Math.ceil(population / foodPerFarm(state));
}

/**
 * Ce qu'un joueur de pierre garde en caisse pour l'étape suivante.
 *
 * Sans ce plancher, mesuré : quarante bâtiments au tick 150, la forêt rasée, et
 * **zéro** bois pour la carrière (8) et les trois technologies (32) — colonie
 * figée à pop 17, âge 1, jusqu'au tick 1 500.
 *
 * La réserve suit l'étape : la carrière, puis la technologie la moins chère,
 * ensuite une maison. Zéro dès que la monnaie existe (`MONEY_START_AGE`) : le
 * budget redevient celui du trésor, géré par le gouverneur.
 */
function stoneAgeReserve(state: GameState): number {
  if (moneyExists(state)) return 0;
  if (countOf(state, "quarry") < 1) return BUILDING_DEFINITIONS.quarry.woodCost;
  if (state.researchedTechs.length < 3) return 10;
  return BUILDING_DEFINITIONS.residence.woodCost;
}

/**
 * Peut-on payer ce bâtiment, dans la monnaie qui le paie ?
 *
 * `moneyFloor` est le plancher historique du gouverneur (`money > 60`), et il
 * ne vaut que pour ce qui se paie en argent. Un bâtiment vendu en matériaux se
 * juge dans LE matériau que la loi demande POUR CET ÂGE (`buildingMaterialCost`
 * — du bois en âge de pierre, des planches à partir de l'âge 2) : son prix,
 * plus la réserve de l'étape suivante — sauf pour la SURVIE
 * (`reserve: false`), parce qu'une colonie qui meurt d'avoir épargné a mal
 * épargné.
 */
export function canPay(
  state: GameState,
  type: BuildingType,
  options: { moneyFloor?: number; reserve?: boolean } = {},
): boolean {
  const moneyFloor = options.moneyFloor ?? 0;
  const material = buildingMaterialCost(type, state.age);
  if (material.wood > 0) {
    const floor =
      options.reserve === false
        ? material.wood
        : Math.max(stoneAgeReserve(state), material.wood);
    return state.resources.wood > floor;
  }
  if (material.planks > 0) {
    // Âge 2 : la réserve de l'étape vaut 0 (l'argent existe), le prix suffit.
    return state.resources.planks > material.planks;
  }
  return moneyExists(state) ? state.resources.money > moneyFloor : true;
}

/**
 * Une hutte sans coin n'est pas un poste, c'est un bras perdu.
 *
 * L'affectation ne lit pas le gisement : une hutte de cueillette garde sa main
 * même quand son coin est épuisé, alors qu'elle ne produit plus rien. Mesuré :
 * cinq huttes mortes pour treize colons laissaient le camp de bûcherons ET la
 * carrière sans main — 2 bois, famine, pop figée à 13.
 *
 * Une hutte devrait être active quand elle peut nourrir et que les fermes ne
 * couvrent pas encore la colonie ; au repos dans les deux autres cas :
 *   - son coin est vide : elle ne produira rien cette année ;
 *   - les fermes couvrent déjà la colonie : la hutte est un bras volé à la
 *     chaîne (2 nourritures pour une main, contre 3 ou 4 pour une ferme).
 *
 * Le geste est à SENS UNIQUE, et c'est une mesure, pas une paresse : les coins
 * se renouvellent d'une unité tous les quelques ticks (`regrowFoodGrounds`),
 * donc une règle qui réveille la hutte dès qu'un coin repasse à 1 la fait
 * osciller au repos/actif à chaque tick et vole la main aux puits. Mesuré :
 * pop 2, zéro étape, la colonie s'effondre. Une unité de cueillette ne paie pas
 * une main ; la ferme, elle, la paie.
 */
export function retireDeadHuts(state: GameState): void {
  const covered = countOf(state, "farm") >= farmsNeeded(state, state.population) + 1;
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "gatheringHut" || !building.active) continue;
    if (!covered && groundInReach(state, building) > 0) continue;
    applyCommand(state, { kind: "setBuildingActive", id: building.id, active: false });
  }
}

function countOf(state: GameState, type: BuildingType): number {
  let count = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type === type) count += 1;
  }
  return count;
}
