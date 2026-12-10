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
import { nominalWaterPerWell } from "@/domain/production/production.js";
import { housingCapacity } from "@/domain/population/population.js";
import { moneyExists } from "@/domain/economy/economy.js";
import type { FoodReservePlan } from "@/domain/storage/reserve.js";
import { canPay, farmsForAgeFoodGoal, farmsNeeded } from "./selfplay.stoneage.js";
import type { BuildingType } from "@/content/buildings.js";
import type { BuildGroup, ParkPriority } from "./selfplay.governor.js";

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
  /**
   * Step167 P5 : les lits que l'âge SUIVANT écrira (4 → 5 → 6 par maison).
   * En mode village, le joeur arme son eau sur cette marche, parce que c'est
   * elle que la porte d'âge attend ; hors village, ce champ vaut la capacité
   * courante et les pins de parc des Steps032–166 gardent exactement leur cible.
   */
  bedsAhead: number;
  /**
   * Step167-bis : la même marche, lue par le PUITS seulement. Hors village elle
   * vaut aussi les lits de l'âge suivant : la garde d'avancement du noyau
exige `puits × 10 > lits suivants`, et une cible calculée sur les lits du
   * moment s'arrête un puits avant elle (mesuré sur D2 : 7 puits pour 70 lits,
   * 56 bouches à 100 %, âge 1 pour toujours). Le parc, lui, garde `bedsAhead`.
   */
  waterBeds: number;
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
  const { state, banking, capNow } = ctx;
  const pop = state.population;
  const housing = ctx.deps.count("residence");
  // Step167 P2: the ladder is no longer bought — a house's beds follow the age
  // (`writeResidenceLevels`). The only way a player adds a slot is therefore a
  // parcel, and the two upgrade steps the governor carried (Step106 `prefer`,
  // `planksShort` insurance) have no purchase left to make.
  return [
    // Step167 P5 : une colonie a plus de bouches que de lits construit un toit
    // AVANT tout le reste. Sans cette ligne, le village de Step167 (5 colons,
    // 0 lit) ne construisait jamais : la porte ci-dessous exige des puits qui
    // couvrent la bouche suivante, et nul ne pose de puits avant d'avoir un toit.
    // Step167 (propriétaire, 2026-12-08) : « l'âge 1 doit être super solide ».
    // Le toit d'abord reste la règle, mais pas au prix de la soif : mesuré sur
    // la carte vide, la ligne sans cette garde bâtissait trois maisons (12 lits)
    // pour deux puits (6 eau), l'eau tombait à **zéro au tick 15** et la barre
    // à **33 %** — la colonie passait tout près d'un départ pour une maison
    // achetée une saison trop tôt. Un joueur qui lit sa barre n'ouvre pas un
    // lit qu'il ne peut pas abreuver : le toit attend donc la première eau.
    [
      pop > housingCapacity(state) &&
        housing < capNow &&
        ctx.deps.count("well") * nominalWaterPerWell(state) + state.resources.water > pop,
      () => ctx.deps.build("residence", false, 20),
    ],
    [
      !banking &&
        housing < capNow &&
        // Step167 P2/P5 : une maison tient QUATRE lits, donc le signal n'est
        // plus « autant de maisons que de colons » (la règle d'un lit par toit)
        // mais « les lits sont pleins ». Mesuré sur la carte vide avec l'ancien
        // test : neuf maisons pour cinq colons, la moitié des lits vides.
        pop >= housingCapacity(state) &&
        // Step153 (P3) : on n'agrandit pas une colonie assoiffée. Mesuré : la
        // ligne de croissance montait jusqu'à 61 habitants pour 30 puits (60
        // eau servie pour 61 bouches) et le banc lisait `water 0` à la fin —
        // une croissance que la loi de l'eau ne tenait pas. Une maison attend
        // donc que les puits couvrent la bouche suivante.
        // Step167 P5 : la porte de l'eau se lit sur les LITS, pas sur les
        // bouches. Mesuré sur la carte vide : 36 lits pour 30 eau servie — les
        // lits se remplissent (l'admission ne regarde que le toit), l'eau
        // tombe à 0, la satisfaction à 0, et la colonie se vide de l'intérieur.
        ctx.deps.count("well") * nominalWaterPerWell(state) > housingCapacity(state) &&
        // Step167 P5 : on n'agrandit pas une colonie affamée non plus. Mesuré
        // sur la carte vide : 35 bouches pour 27 nourritures (9 fermes),
        // grenier tombé à 14 et la porte de l'âge jamais franchie. Une maison
        // attend donc que les fermes couvrent la bouche suivante — la même
        // forme que la porte de l'eau juste au-dessus.
        ctx.deps.count("farm") >= farmsNeeded(state, pop + 1) &&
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
    farmsNeeded(state, pop + 1) + (thinGround ? 1 : 0),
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
  return [
    // D2 (2026-11-19): size on the NOMINAL yield read from the law, never on a
    // written-down 2 — the +1 stays the margin, and a drought is absorbed by
    // the water stock rather than by capacity.
    [
      !banking &&
        // Step167 P5 : le puits se dimensionne sur les LITS, comme la porte de
        // l'eau des maisons. Mesuré sur la carte vide : dix puits (30) pour
        // sept maisons (28 lits) étaient justes à l'âge 1, puis l'âge 2 a porté
        // les mêmes maisons à 35 lits d'un coup — un puits de retard, l'eau à
        // zéro, la satisfaction à zéro, la colonie vidée.
        // Step167 P5 : la cible se lit sur les lits que la porte d'âge va
        // ouvrir (`waterBeds`), pas seulement sur ceux du moment. Mesuré sur
        // la carte vide : le village s'arrête à 20 puits (la cible des 56 lits
        // de l'âge 1, `ceil(56/3)+1`), l'âge 2 en écrit 70, donc 24 puits — la
        // garde d'avancement du noyau attend une eau que cette ligne ne
        // construit jamais, et la porte reste fermée pour toujours.
        ctx.deps.count("well") <
          Math.ceil(Math.max(housingCapacity(state), ctx.waterBeds) / nominalWaterPerWell(state)) + 1 &&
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
  // Step167 P5 : le confort de l'âge 3 se lit sur les parcs (1 pour 10
  // habitants) et sur rien d'autre. Le plafond de trois parcs de Step074
  // répondait à l'AIR ; dès que la barre compte aussi le confort, il plafonne
  // la colonie à 30 habitants contents. Le joueur suit donc la loi — mais
  // seulement quand l'âge suivant change vraiment les lits (mode village),
  // pour que les pins de D2 ne bougent pas.
  // Step170 : le joueur lit la règle de la PARTIE, pas la constante livrée.
  const comfortParks = Math.ceil(
    ctx.bedsAhead / state.rules.needs.comfortPopulationPerPark,
  );
  const parkCap = ctx.bedsAhead > housingCapacity(state) ? Math.max(3, comfortParks) : 3;
  const parkGate =
    !banking &&
    ctx.deps.count("park") < parkCap &&
    (state.pollution > 25 ||
      (moneyExists(state) && state.resources.money > 200) ||
      // Le confort qui va s'ouvrir est une raison de poser un parc, comme la
      // pollution : sans cette ligne, un village à 84 bouches entre à l'âge 3
      // avec trois parcs et sa barre tombe à zéro au tick suivant.
      ctx.bedsAhead > housingCapacity(state)) &&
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
  /** Step167 : les puits ne couvrent plus les bouches, le puits passe devant. */
  waterShort = false,
): Array<BuildGroup | "parkHoist" | "wellHoist"> {
  const hoistsPark =
    hoist.parkPriority === "park-before-camp" && hoist.parkGate && hoist.secondCampNext;
  const planned: Array<BuildGroup | "parkHoist"> = hoistsPark
    ? order.flatMap((group) =>
        group === "industry"
          ? (["parkHoist", group] as Array<BuildGroup | "parkHoist">)
          : [group],
      )
    : [...order];
  // Step167 P5 : la soif est le seul besoin qui tue en un tick. Mesuré sur la
  // carte vide : sans ce hissage, la colonie construisait toit puis ferme et
  // l'eau tombait à **zéro au tick 15**, satisfaction **33 %**, avec deux puits
  // (6 eau) pour douze lits. Le puits passe donc devant TOUT quand sa production
  // ne couvre plus les bouches — pas « avant les fermes » : avant le toit.
  return waterShort ? ["wellHoist", ...planned] : planned;
}
