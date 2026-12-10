import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { buildingMaterialCost } from "@/content/prices.js";
import {
  FOOD_PER_COLONY_CENTER_PER_TICK,
  foodPerFarm,
} from "@/domain/production/production.js";
import { groundInReach } from "@/domain/production/gathering.js";
import { moneyExists } from "@/domain/economy/economy.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { foodEquilibriumStock } from "@/domain/storage/spoilage.js";
import { FOOD_SPOILAGE_RATE_PER_TICK } from "@/content/conservation.js";
import { AGE_MILESTONES } from "@/content/progression.js";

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
 * La réserve suit l'étape : la carrière, puis la technologie que l'âge demande,
 * ensuite une maison. Le nombre de technologies venait d'un `3` écrit en dur —
 * la porte des Steps 023-153 ; depuis Step154 l'âge de pierre en demande deux
 * et la troisième (`tradeRoutes`) attend l'âge 2. Le lire sur les jalons, et
 * non sur une constante, évite qu'une porte déplacée laisse le joueur épargner
 * pour une dépense qui n'existe plus. Zéro dès que la monnaie existe
 * (`MONEY_START_AGE`) : le budget redevient celui du trésor, géré par le
 * gouverneur.
 */
function stoneAgeReserve(state: GameState): number {
  if (moneyExists(state)) return 0;
  if (countOf(state, "quarry") < 1) return BUILDING_DEFINITIONS.quarry.woodCost;
  const techGoal =
    AGE_MILESTONES[state.age]?.find((m) => m.dimension === "techs")?.threshold ?? 0;
  if (state.researchedTechs.length < techGoal) return 10;
  return BUILDING_DEFINITIONS.residence.woodCost;
}

/**
 * Fermes qu'un joueur de pierre pose pour atteindre le stock que SON ÂGE
 * demande (Step154).
 *
 * La doctrine annuelle (`planFoodReserve`, cinq ticks) refuse de choisir un
 * compte de fermes dont l'équilibre déborderait le grenier : à pop 14 et quatre
 * nourritures par ferme (Crop Rotation), quatre fermes tiennent 83 et cinq en
 * promettent 212 pour une capacité de 180 — la cinquième est donc rejetée.
 * C'est la bonne règle pour dimensionner une année, et la mauvaise pour
 * atteindre un stock ponctuel : la porte de l'âge demande 100 nourritures, et
 * cinq fermes remplissent le grenier à 180. Le joueur qui vise le jalon paie
 * donc la ferme que la doctrine écarterait, et le surplus au-delà du seuil est
 * ce que le tick jette — un prix acceptable pour une porte, pas une seconde
 * loi de réserve.
 *
 * Lit la loi du jeu (`foodEquilibriumStock`, `foodCapacity`, les rendements) et
 * s'arrête au premier compte qui tient le but, grenier plafonné compris.
 * Renvoie 0 quand l'âge ne demande pas de stock de nourriture.
 */
export function farmsForAgeFoodGoal(state: GameState): number {
  const milestone = AGE_MILESTONES[state.age]?.find(
    (m) => m.dimension === "stock" && m.resource === "food",
  );
  if (!milestone || state.population <= 0) return 0;
  const goal = milestone.threshold;
  if (state.resources.food >= goal) return 0;
  const yieldPerFarm = foodPerFarm(state);
  if (yieldPerFarm <= 0) return 0;
  const roof = foodCapacity(state);
  for (let farms = 0; farms <= 200; farms++) {
    const production = FOOD_PER_COLONY_CENTER_PER_TICK + farms * yieldPerFarm;
    const steady = foodEquilibriumStock(
      state.population,
      production,
      FOOD_SPOILAGE_RATE_PER_TICK,
    );
    if (Math.min(steady, roof) >= goal) return farms;
  }
  return 0;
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
