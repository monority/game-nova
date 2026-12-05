/**
 * Les cinq groupes de croissance du joueur de banc : logements, fermes, puits,
 * industrie, parc (Step108).
 *
 * Extraits de `playGame` le 2026-12-05. Ce qui reste dans la boucle est le
 * « noyau fixe » (nourriture d'urgence, chaîne de la banque, recherche,
 * ateliers, entrepôts) et l'ordre dans lequel les groupes parlent ; ce module ne
 * contient que les CONDITIONS de croissance, celles qui changent à chaque fois
 * qu'une règle du jeu bouge.
 *
 * Chaque groupe est une liste `[condition, action]` : la boucle essaie dans
 * l'ordre et la première action qui RéUSSIT gagne le tick. Une condition fausse
 * déçoit sans rien dépenser — c'est le contrat d'origine, inchangé.
 */
import type { GameState } from "@/domain/simulation/state.js";
import { buildingMaterialCost } from "@/content/buildings.js";
import { housingCapacity } from "@/domain/population/population.js";
import { nominalWaterPerWell } from "@/domain/production/production.js";
import { moneyExists } from "@/domain/economy/economy.js";
import type { FoodReservePlan } from "@/domain/storage/reserve.js";
import { canPay, farmsForAgeFoodGoal, farmsNeeded } from "./selfplay.stoneage.js";
import type { BuildingType } from "@/content/buildings.js";
import type { BuildGroup, ParkPriority, ResidenceUpgradePolicy } from "./selfplay.governor.js";

/** Une entrée de la liste de priorités : condition, puis action. */
export type Step = [boolean, () => boolean];

/**
 * Ce que les groupes font au monde, injecté par la boucle plutôt qu'importé :
 * le gouverneur appelle ce module, ce module ne rappelle pas le gouverneur.
 * Sans ça, les deux fichiers s'importeraient l'un l'autre.
 */
export interface GrowthDeps {
  count(type: BuildingType): number;
  build(type: BuildingType, road: boolean, reserve: number): boolean;
  buildNearDeposit(
    type: BuildingType,
    deposits: GameState["woodDeposits"],
    road: boolean,
    reserve: number,
  ): boolean;
  buildPark(): boolean;
  /** Monte l'étage le moins cher. */
  upgrade(): boolean;
  /** Ce qu'un tick de cueillette apportera encore. */
  foodGround(): number;
}

export interface GrowthContext {
  deps: GrowthDeps;
  state: GameState;
  /** La banque est-elle en cours (rien ne se construit pendant la course) ? */
  banking: boolean;
  /** Le cap de logements de ce moment (`growthCap` après l'âge 2). */
  capNow: number;
  reserve: FoodReservePlan;
  campCap: number;
  residencePolicy: ResidenceUpgradePolicy;
}

export interface GrowthGroups {
  housing: Step[];
  farm: Step[];
  well: Step[];
  industry: Step[];
  park: Step[];
  /** La porte du parc, partagée avec l'ordre parc/camp du noyau. */
  parkGate: boolean;
  /** La condition du second camp, comparée à `park` par `park-before-camp`. */
  secondCampNext: boolean;
}

const housingGroup = (ctx: GrowthContext): Step[] => {
  const { state, banking, capNow, residencePolicy } = ctx;
  const pop = state.population;
  const housing = ctx.deps.count("residence");
  const upgrade = (): boolean => ctx.deps.upgrade();
  return [
    // Step106: a rung before a parcel. Both give exactly one slot; the rung
    // costs stone (and later tools) and no plank, the parcel costs a plank
    // and a cell. Gated on the colony actually being short of slots, so it
    // never spends stone the opening needs.
    [
      !banking &&
        (residencePolicy === "prefer" || residencePolicy === "depth") &&
        pop >= housingCapacity(state),
      upgrade,
    ],
    // `planksShort` asks the same question from the other side: the ladder only
    // exists for a colony that cannot pay a parcel, which is what makes it
    // insurance rather than a second price list. The policy id keeps its Step104
    // name; what it reads is the material price OF THE CURRENT AGE (timber in
    // the stone age, planks from Age 2 — `buildingMaterialCost`).
    [
      !banking &&
        residencePolicy === "planksShort" &&
        pop >= housingCapacity(state) &&
        // Un seul des deux montants est non nul selon l'âge : `||` teste donc
        // exactement la monnaie que la maison coûte aujourd'hui.
        //
        // Les parenthèses sont la règle, pas du style : sans elles `&&` lie plus
        // fort que `||` et la clause « planches insuffisantes » sortait du test
        // de politique — mesuré (2026-12-05), le joueur `never` montait 14 étages
        // dès l'âge 2 et la ligne Step084 finissait à pop 99 pour un plafond de
        // 86. Le palier `planksShort` ne doit parler que pour `planksShort`.
        (state.resources.wood < buildingMaterialCost("residence", state.age).wood ||
          state.resources.planks < buildingMaterialCost("residence", state.age).planks),
      upgrade,
    ],
    [
      !banking &&
        housing < capNow &&
        pop >= housing &&
        // Step153 (P3) : on n'agrandit pas une colonie assoiffée. Mesuré : la
        // ligne de croissance montait jusqu'à 61 habitants pour 30 puits (60
        // eau servie pour 61 bouches) et le banc lisait `water 0` à la fin —
        // une croissance que la loi de l'eau ne tenait pas. Une maison attend
        // donc que les puits couvrent la bouche suivante.
        ctx.deps.count("well") * nominalWaterPerWell(state) > pop &&
        canPay(state, "residence", { moneyFloor: 60 }),
      () => ctx.deps.build("residence", false, 20),
    ],
  ];
};

const farmGroup = (ctx: GrowthContext): Step[] => {
  const { state, banking, reserve } = ctx;
  const pop = state.population;
  // Step152: the ground is a CLOCK, not a source. A band that keeps eating off
  // it and builds nothing stands on a larder that empties in about 125 ticks;
  // the farm is the answer, so the bench buys the target farm count
  // `ceil(pop / foodPerFarm)` once fewer than ~40 ticks of gathering are left.
  const thinGround = ctx.deps.foodGround() < pop * 40;
  // Step153 (P3) : les fermes se dimensionnent sur la LOI, pas sur le seul
  // épuisement des coins. Une main de ferme nourrit `foodPerFarm` bouches ;
  // tant qu'il en manque, chaque hutte garde une main qui pourrait tenir le
  // camp. Mesuré : cinq huttes + trois fermes pour treize colons laissaient
  // 0 bois au tick 1500.
  // Step154 : la porte de l'âge peut demander un STOCK que la doctrine
  // annuelle ne vise pas (120 nourritures à l'âge de pierre). Un joueur qui
  // vise le jalon paie la ferme qui le remplit, même si le grenier débordera
  // ensuite ; `farmsForAgeFoodGoal` lit ce compte sur la loi du jeu.
  const farmTarget = Math.max(
    reserve.farms,
    farmsForAgeFoodGoal(state),
    farmsNeeded(state, pop) + (thinGround ? 1 : 0),
  );
  return [
    [
      !banking && ctx.deps.count("farm") < farmTarget && canPay(state, "farm", { reserve: false }),
      () => ctx.deps.build("farm", true, 20),
    ],
  ];
};

const wellGroup = (ctx: GrowthContext): Step[] => {
  const { state, banking } = ctx;
  const pop = state.population;
  return [
    // D2 (2026-11-19): size on the NOMINAL yield read from the law, never on a
    // written-down 2 — the +1 stays the margin, and a drought is absorbed by
    // the water stock rather than by capacity.
    [
      !banking &&
        ctx.deps.count("well") < Math.ceil(pop / nominalWaterPerWell(state)) + 1 &&
        canPay(state, "well", { reserve: false }),
      () => ctx.deps.build("well", true, 20),
    ],
  ];
};

const industryGroup = (ctx: GrowthContext): Step[] => {
  const { state, banking, campCap } = ctx;
  return [
    // Step153 (P3) : le camp est la CHAÎNE, pas une dépense de confort — il
    // ne passe pas par le plancher, sinon une colonie à 12 bois (sous la
    // réserve de la carrière) ne poserait jamais le seul bâtiment qui produit
    // du bois. Son propre prix (2) suffit.
    [
      !banking && ctx.deps.count("lumberCamp") < campCap,
      () => ctx.deps.buildNearDeposit("lumberCamp", state.woodDeposits, true, 20),
    ],
    [
      !banking && ctx.deps.count("quarry") < 1 && canPay(state, "quarry", { reserve: false }),
      () => ctx.deps.buildNearDeposit("quarry", state.stoneDeposits, true, 20),
    ],
  ];
};

/**
 * Step074: up to three parks. One was enough while growth stopped at pop 24 for
 * other reasons; with housing open the measured blocker is air quality itself
 * (quality 21 against the admission gate of 25, pollution 79), so a single park
 * left a big settlement unable to grow.
 *
 * Step125: the park keeps `first` for the trades' policy. It extracts nothing —
 * it is the regrowth tool, and Step124 measured that moving it is a second
 * effect (the second camp took the cell the park regrew the served pile from).
 * Only the trades that harvest a deposit get `depositPolicy`'s preference.
 * Step128: the park has its OWN placement argument (`parkPlacement`), default
 * `first`, so a pass can ask it not to cover a pile twice without touching
 * either the camps' policy or the park/camp order.
 */
export function growthGroups(ctx: GrowthContext): GrowthGroups {
  const { state, banking, campCap } = ctx;
  // Step127 : la porte du parc, lue une seule fois pour que le hissage ne
  // puisse pas la changer (Step074 : `pollution > 25` ou trois parcs). Et la
  // condition du second camp, celle de l'`industryGroup`.
  // Le second volet est une question d'ARGENT, pas de matériaux : un joueur
  // pose un parc pour son air, ou parce qu'il peut le payer sans compter.
  const parkGate =
    !banking &&
    ctx.deps.count("park") < 3 &&
    (state.pollution > 25 || (moneyExists(state) && state.resources.money > 200)) &&
    canPay(state, "park");
  const secondCampNext =
    !banking &&
    ctx.deps.count("lumberCamp") === 1 &&
    campCap > 1 &&
    canPay(state, "lumberCamp", { reserve: false });
  return {
    housing: housingGroup(ctx),
    farm: farmGroup(ctx),
    well: wellGroup(ctx),
    industry: industryGroup(ctx),
    park: [[parkGate, () => ctx.deps.buildPark()]],
    parkGate,
    secondCampNext,
  };
}

/** Le groupe par son nom, comme `buildOrderFor` les nomme. */
export function groupOf(groups: GrowthGroups, name: keyof GrowthGroups): Step[] {
  return groups[name] as Step[];
}

/**
 * Step127 — l'ordre des chantiers d'un tick, parc compris, comme une lecture.
 *
 * L'ordre est celui de la posture, sauf quand le joueur hisse le parc : dans ce
 * cas un `"parkHoist"` s'insère juste devant le groupe `industry`, donc devant
 * le second camp, et nulle part ailleurs. La fonction ne décide pas SI le parc
 * peut être payé — la boucle le demande à ses propres conditions — elle décide
 * seulement OÙ l'essai se présente, ce qui est exactement ce que Step127 mesurait.
 *
 * Extrait de `playGame` le 2026-12-05 : la décision était une expression dans le
 * `flatMap` du noyau, donc seule une partie de 400 ticks pouvait la lire. Comme
 * une fonction, elle se pin sur un état construit.
 */
export function planOrder(
  order: readonly BuildGroup[],
  hoist: { parkPriority: ParkPriority; parkGate: boolean; secondCampNext: boolean },
): Array<BuildGroup | "parkHoist"> {
  const hoistsPark =
    hoist.parkPriority === "park-before-camp" && hoist.parkGate && hoist.secondCampNext;
  if (!hoistsPark) return [...order];
  return order.flatMap((group) =>
    group === "industry" ? (["parkHoist", group] as Array<BuildGroup | "parkHoist">) : [group],
  );
}
