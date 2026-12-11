import { expect } from "vitest";
import { cellKey, orthogonalNeighbors } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks, type TickFlows } from "@/domain/simulation/tick.js";
import type { IndustryAllocationPolicy } from "@/domain/jobs/jobs.js";
import { allRoadCells } from "@/domain/road/road.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { buildingMaterialCost } from "@/content/prices.js";
import { roadMoneyCostPerCell } from "@/content/roads.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  foodProductionPerTick,
  nominalWaterPerWell,
} from "@/domain/production/production.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { moneyExists } from "@/domain/economy/economy.js";
import { foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { housingCapacity } from "@/domain/population/population.js";
import { isActive } from "@/domain/building/building.js";
import { maxResidenceLevel, residenceLevelDefinition } from "@/content/residence.js";
import { canPay, retireDeadHuts } from "./selfplay.stoneage.js";
import { applyMothballBands, type MothballReport } from "./selfplay.mothballs.js";
import { growthGroups, groupOf, planOrder, type GrowthDeps } from "./selfplay.growth.js";

export type { MothballReport };
import { FOOD_TRIAGE_TICKS, planFoodReserve } from "@/domain/storage/reserve.js";
import {
  TOOLS_PER_WORKSHOP_BATCH,
  WEAR_INTERVAL_TICKS,
  ticksUntilToolBill,
  toolReserveTarget,
} from "@/domain/building/tools.js";
import { transformingWorkshops } from "@/domain/production/transformation.js";
import { parseSave, serialize } from "@/application/persistence/save.js";
import { freeCell, mustOk } from "./helpers.js";
import type { WorldConfig } from "@/domain/world/world.js";
import type { EventFrequency } from "@/domain/events/events.js";

/**
 * Self-play governor (Step021, extracted Step048): a scripted governor
 * plays the D2 day-0 colony headlessly through the full MVP loop -
 * Foundation surplus, Specialization techs, Age-1 milestones, transition,
 * Age-2 growth - asserting global invariants every tick. Shared by
 * selfplay.test.ts (gates) and measure.test.ts (Step048 trajectories).
 *
 * Step065: the Age-2 market (and the Step021 project mode that existed
 * only to afford its 2 planks) is gone with the market itself.
 *
 * Verified governor doctrine (do not reorder without evidence, Step020):
 * bank-to-400 before the tech run; workshops compound while banking;
 * emergency food builds only on structural (staffed-capacity) deficit;
 * priority lists must fall through on failure; triage rests water/wood/
 * stone getters (never commerce) when food runs thin.
 *
 * Step068: food is sized by the reserve doctrine, not by the exact balance.
 * Step056's `ceil(pop / yield)` leaves no margin, and with the 3%/tick
 * conservation of Step067 its fixed point is zero — the colony then lives on
 * the starvation boundary (one death and one admission per tick, permanently
 * unfed). `planFoodReserve` (src/domain/storage/reserve.ts) answers the
 * question instead: farms for a reserve of FOOD_RESERVE_TICKS of consumption,
 * capped by the granary, and the triage floor is expressed in the same ticks.
 *
 * The references this player answers to, as the owner reads them (2026-11-26,
 * Step115): oxygen — Nova's air quality, so the `park` group — is a small
 * permanent loop in The Crust, not a pilot; what a colony is built out of is
 * matter and its transformation (wood -> planks -> tools, the chain the fixed
 * core keeps awake), as in Kingdoms Reborn. Hence the hierarchy survival ->
 * chain -> shelter -> comfort, with the two floors that actually kill in front
 * of it (`layeredOrder`), and hence `park` last. Moving the chain ahead of
 * survival was measured, not assumed: three hierarchies over 183 games score
 * 0.867 / 0.844 / 0.844, so the order of the groups is not the lever — the
 * fixed core and the two floors are (Step115 report, §3 bis).
 *
 * Step120 — the player finally reads the tool bill it is charged. Step119 made
 * the bill legible to the human; the governor still walked into it blind, and
 * Step118 had measured the consequence at `campCap = 2`: the water band rests
 * every workshop, the workshops are the only source of tools, the unpaid bill
 * rests the wells, and a colony with no tools never wakes them again. The
 * policy here is a reading, not a rule change: the bill's size, its deadline
 * and the workshops' real capacity come from the game's own functions
 * (`readToolReserve`), and they only decide two existing decisions — whether
 * the workshop band may fall asleep this close to a bill, and whether the
 * level-3 rung (2 tools) may be bought out of the reserve. The first was
 * ELECTED by the 183-game bench (`ELECTED_TOOL_POLICY`), the second measured as
 * a loser; nothing in `src/` reads either, and `shipped` remains byte-for-byte
 * the player above.
 */

/**
 * Le plateau du banc — le MÊME que celui du jeu depuis Step153 (P3).
 *
 * Il portait 60 bois et 60 pierre, valeur gardée "pour que les pins des Steps
 * 032–151 restent reproductibles". Ce raisonnement suppose que le bois est un
 * détail : dans une économie où la progression se paie en bois, ce plateau ne
 * nourrit plus rien. Mesuré (2026-12-04) : la forêt est rasée avant le tick 100
 * (`woodLeft = 0`), la colonie se fige à pop 13 avec 6 technologies, la carrière
 * pleine de pierre (60) et 2 bûches en caisse — aucune maison, aucune ferme,
 * plus rien à construire, et 795 $ qui ne servent à rien.
 *
 * Step151 avait déjà mesuré la même chose sur le plateau livré et l'avait porté
 * à 120 + 120 ("100 = no gate in 600 ticks"). Le banc joue donc le plateau du
 * jeu : un banc qui mesure un plateau que le jeu ne distribue pas mesure un
 * autre jeu.
 */
export const SELFPLAY_CONFIG = {
  seed: "selfplay",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 5, y: 5, amount: 120 }, { x: 11, y: 4, amount: 120 }],
  // 60 → 300 le 2026-12-10 (Step177), parce que la PIERRE a enfin un client :
  // le puits la paie depuis l'âge 2. À 60, le plateau du banc portait trente
  // fois moins de pierre qu'un seul gisement livré (six de 300) : le
  // trente-cinquième puits n'était plus payable et 5 bouches restaient sans
  // eau — un plafond du HARNAIS, pas de la règle. Mesuré : à 300, les 16 gardes
  // de `selfplay.test.ts` repassent avec leurs pins INCHANGÉS (835 / 31 / 141,
  // 1477 / 1475 / 1462), parce qu'avant cette règle la pierre n'était jamais
  // consommée : la quantité ne comptait pas, elle compte maintenant.
  stoneDeposits: [{ x: 10, y: 10, amount: 300 }],
};

export const SELFPLAY_TICK_BUDGET = 1500;

/**
 * Step107: the postures the learner is allowed to try. Each field is a
 * decision the shipped governor takes once, in a rule that can never revisit
 * it — that is exactly how the wood chain ended up asleep for a whole run
 * (Step106). Making the choice a named value turns it into something a bench
 * can vary and a score can rank, without a single default moving:
 *
 *  - `workshops: "shipped"` rests workshops below `water < pop` and wakes them
 *    only above `water > pop * 2` (a band a colony living hand-to-mouth never
 *    reaches); `"managed"` also wakes them whenever the chain is short of
 *    wood, planks or tools, which is the player action Step106 had to force.
 *  - `getters: "shipped"` rests the lumber camp and the quarry under the food
 *    triage floor and NEVER wakes them; `"managed"` keeps resting them only
 *    while the granary is structurally short (production below consumption)
 *    and wakes them as soon as it is not; `"stock"` (Step161) reads the store
 *    instead of the rate — the chain rests only while the granary is EMPTY,
 *    and goes back to work as soon as there is food left to spend. It is the
 *    hypothesis Step160 left unmeasured: a player that reads its reserve
 *    rather than its per-tick rate has wood, therefore tools, therefore a
 *    bill it can pay. Nothing measures it but the famine bench, and no default
 *    carries it.
 *  - `advance: "shipped"` moves from Age 1 to Age 2 once; `"opportunist"`
 *    moves on again whenever the next gate opens, which is how a colony can
 *    reach Age 3 inside one run.
 *  - `ordering` (Step108) is the sequence of the five growth groups. The
 *    shipped order is the list Step106 shipped; the other two are the two
 *    answers a player gives when asked what comes first — the colony, or the
 *    means that feed it.
 */
export interface GovernorTuning {
  workshops: "shipped" | "managed";
  getters: "shipped" | "managed" | "stock";
  advance: "shipped" | "opportunist";
  /** Step108: the order of the five growth groups (see `BUILD_ORDERS`). */
  ordering: BuildOrder;
}

/** Step108: a fixed sequence of growth groups. */
export type FixedBuildOrder = "shipped" | "foodFirst" | "industryFirst";

/**
 * Step114: which growth group the governor tries first. The three fixed
 * sequences are the answers a player writes down once; `urgency` is the answer
 * a player gives when asked again every tick — it recomputes the order from
 * what the colony is actually short of (see `urgencyOrder`).
 *
 * Step115: `layered` is the same reading, put back in the order the two
 * reference games teach (see `layeredOrder`): the shortage that kills first,
 * then the means that pay for everything else, then shelter, then comfort —
 * whose last rank is the owner's correction of 2026-11-26 (oxygen, and so air
 * quality, is secondary in The Crust).
 */
export type BuildOrder = FixedBuildOrder | "urgency" | "layered";

/** The five groups the growth half of the priority list is made of. */
export type BuildGroup = "housing" | "farm" | "well" | "industry" | "park";

/**
 * Step108: three build orders, the same entries in a different sequence. The
 * fixed core above them (emergency food, banking workshops, research, the
 * workshop cap, warehouses) does not move: those are the rules Step085 proved,
 * and reordering them would test a different player, not a different order.
 *
 *  - `shipped` is the list Step106 shipped, entry for entry;
 *  - `foodFirst` is the "colony first" answer: farms and wells before beds,
 *    which is what a player does when the granary is the binding constraint;
 *  - `industryFirst` is the "means first" answer: the camp and the quarry
 *    before anything they would feed, which is what a player does when the
 *    tools and planks are the binding constraint.
 */
export const BUILD_ORDERS: Record<FixedBuildOrder, BuildGroup[]> = {
  // Step167 P5 : l'ordre du village — toit, puis PUITS, puis ferme. Une maison
  // apporte quatre ou cinq bouches d'un coup ; l'eau doit arriver avant la
  // nourriture, sinon la colonie boit son stock et se vide (mesuré : eau 0,
  // satisfaction 0, 35 → 31 bouches).

  // Step167 P5 : le toit d'abord, puis la ferme, puis le puits. Les puits
  // passaient devant dans un premier essai : mesuré, douze puits (36) pour sept
  // fermes, bois zéro, **nourriture zéro** et colonie figée à 29 bouches.
  shipped: ["housing", "farm", "well", "industry", "park"],
  foodFirst: ["farm", "well", "housing", "industry", "park"],
  industryFirst: ["industry", "housing", "farm", "well", "park"],
};

/**
 * Step114 — the intelligent order: instead of a sequence written once, ask each
 * tick what the colony is short of and pay the biggest gap first.
 *
 * Each growth group gets a deficit in its own unit, normalised to a share of
 * the need (0 = nothing missing, 1 = nothing there), so the five numbers are
 * comparable without pretending a bed and a tick of water are the same thing.
 * The groups are then laid in descending deficit, and a group with nothing
 * missing stays behind them in the shipped order — this only ever reorders the
 * entries the fixed lists already contain.
 *
 *  - `farm`: ticks of food against the reserve target (`planFoodReserve`), and
 *    the reserve plan's own farm count, whichever is further from met;
 *  - `well`: wells the nominal yield asks for against wells built, or ticks of
 *    water against two, whichever is further from met;
 *  - `housing`: colonists with no bed at all;
 *  - `industry`: the chain's three stocks (wood, planks, tools) against one per
 *    colonist, as the worst of the three — a player with a full quarry and no
 *    camp is not short of industry, they are short of wood;
 *  - `park`: pollution over 60, which is where the air band starts resting
 *    producers.
 *
 * The thresholds are the game's own (the reserve target, the water band's
 * two ticks, one tool per colonist) or the governor's own existing bands, so
 * the order is derived from the same facts the groups are gated on. Nothing in
 * `src/` reads it: this is the harness's answer to "what would a player build
 * next", not a rule.
 */
export function urgencyOrder(state: GameState): BuildGroup[] {
  const { deficit } = readGroups(state);
  return [...BUILD_ORDERS.shipped].sort(
    (a, b) => deficit[b] - deficit[a] || BUILD_ORDERS.shipped.indexOf(a) - BUILD_ORDERS.shipped.indexOf(b),
  );
}

/**
 * Step115 — the order the references put first, corrected by the owner
 * (2026-11-26).
 *
 * The owner asked that the player be *logical and coherent with The Crust and
 * Kingdoms Reborn*, then corrected the reading of both games: **oxygen is
 * SECONDARY there; what those games are about is the materials and the layers,
 * turning one resource into another** — ore into steel, steel into parts and
 * into science; wood into planks, planks into tools, grain into bread. Comfort
 * and life-support quality are small loops you keep running, not the thing you
 * spend decisions on.
 *
 * Where that correction BITES in Nova is the fixed core, not this order: the
 * transformation itself is the workshop chain (wood → planks → tools), and
 * workshops are built and woken ABOVE every growth group in `playGame`, under
 * the workshop cap and `manageMothballs`. This order only decides which of the
 * five growth groups comes first once the core has had its turn, and its
 * `industry` group buys the lumber camp and the quarry — extraction, the layer
 * the chain is *fed* from, not the chain. Measured, not argued (three boards,
 * same switches, both variants): reading the correction literally as "the chain
 * comes first" (industry rank 0, `farm`/`well` rank 1) scores **0.844**
 * (base 0.826 · mirror 0.855 · far 0.851) against **0.867** for the survival
 * tiers below, and putting all three chains in one rank scores the same 0.844 to
 * the digit. The literal version buys a marginally earlier camp and pays for it
 * with later farms on the two boards that have room. So the hierarchy keeps the
 * groups that kill in front — The Crust's "fix the blocker" — and expresses the
 * owner's point where it can actually pay: comfort last, chain first in the core.
 *
 *  - **Rank 0 — the loops that kill** (`farm`, `well`): an empty granary or a dry
 *    cistern is the only thing that ends a colony in Nova, so these two are
 *    never left behind — the small permanent loops, kept alive before any
 *    project (The Crust's oxygen and rations; Kingdoms Reborn's granary before
 *    the first winter).
 *  - **Rank 1 — the means** (`industry`): wood, and the camp and quarry that
 *    feed the workshop chain. With no planks and no tools nothing else can
 *    even be paid for.
 *  - **Rank 2 — the settlement** (`housing`): a missing bed limits growth, it
 *    starves nobody.
 *  - **Rank 3 — the oxygen of Nova** (`park`): air quality is a growth ceiling,
 *    and in both games comfort comes after everything that produces.
 *
 * The survival groups also carry a floor of the game's own doctrine, and
 * crossing it puts the group in front of the whole hierarchy:
 *
 *  - `farm` is in the red below the triage floor (`FOOD_TRIAGE_TICKS` of
 *    consumption — where the tick itself rests the getters);
 *  - `well` is in the red below one tick of water, which is the cistern empty
 *    rather than merely thin.
 *
 * Kingdoms Reborn's "stock before the winter" is already in the reading and
 * needs no second clause: the farm deficit is measured against the reserve plan
 * (`planFoodReserve`, five ticks of consumption) and the plan's own farm count,
 * and `forecastLeanSeason` confirms that with today's conservation and season
 * constants the store is only uncovered below `0.58 ticks` of consumption
 * (`pop × (1 − 0.97^15) / 0.97^15`), well under the two-tick floor — so a winter
 * flag would never fire before the floor already does. Measured, not assumed:
 * the first bench of this step carried that flag and this one does not, and the
 * 61 postures scored identically.
 *
 * Everything else is the same reading Step114 took: the five deficits, in the
 * same units, only arranged by what a shortage costs instead of by how big it
 * is. A group with nothing missing still waits in the shipped order, and the
 * result is still a permutation of the five groups.
 */
export function layeredOrder(state: GameState): BuildGroup[] {
  const { deficit, red } = readGroups(state);
  const shipped = (group: BuildGroup) => BUILD_ORDERS.shipped.indexOf(group);
  return [...BUILD_ORDERS.shipped].sort((a, b) => {
    // The blocker first, whatever the hierarchy says: famine or a dry cistern.
    if (red[a] !== red[b]) return red[a] ? -1 : 1;
    // Inside the red, the biggest shortage; outside it, the tier decides and
    // the shortage only separates two groups of the same tier.
    if (!red[a] && TIER[a] !== TIER[b]) return TIER[a] - TIER[b];
    return deficit[b] - deficit[a] || shipped(a) - shipped(b);
  });
}

/**
 * Step115: what a shortage costs, in the order the references put them. Lower
 * is more urgent; the two survival groups share a tier so their shortage
 * decides between them. `park` is the oxygen analogue and comes last (see
 * `layeredOrder` for why the chain leads in the core rather than here).
 */
const TIER: Record<BuildGroup, number> = {
  farm: 0,
  well: 0,
  industry: 1,
  housing: 2,
  park: 3,
};

/**
 * The five readings themselves, shared by both orders so the deficits the two
 * players compare can never drift apart: `urgency` sorts by `deficit` alone,
 * `layered` sorts by `red` then `TIER` then `deficit`.
 */
function readGroups(state: GameState): {
  deficit: Record<BuildGroup, number>;
  red: Record<BuildGroup, boolean>;
} {
  const pop = state.population;
  const reserve = planFoodReserve(state);
  const foodTicks =
    pop === 0 ? 0 : state.resources.food / (pop * FOOD_PER_COLONIST_PER_TICK);
  const foodDeficit = Math.max(
    ratio(foodTicks, reserve.targetTicks),
    ratio(countType(state, "farm"), reserve.farms),
  );
  const waterTicks = pop === 0 ? 0 : state.resources.water / pop;
  // Step167 P5 : l'eau se mesure sur les LITS en plus des bouches. Une maison
  // ouvre quatre ou cinq bouches d'un coup : compter les puits sur la
  // population seule laissait la colonie « à l'équilibre » à 27 bouches et
  // 27 eau servie, avec trente-deux lits à remplir et un stock à zéro.
  const wellsWanted =
    Math.ceil(Math.max(pop, housingCapacity(state)) / nominalWaterPerWell(state)) + 1;
  const waterDeficit = Math.max(
    ratio(waterTicks, 2),
    ratio(countType(state, "well"), wellsWanted),
  );
  const homeless = Math.max(0, pop - housingCapacity(state));
  const industryDeficit = Math.max(
    ratio(state.resources.wood, pop * 2),
    ratio(state.resources.planks, pop),
    ratio(state.resources.tools, pop),
  );
  const parkDeficit = state.pollution > 60 ? Math.min(1, (state.pollution - 60) / 40) : 0;
  const deficit: Record<BuildGroup, number> = {
    farm: foodDeficit,
    well: waterDeficit,
    housing: ratio(pop - homeless, pop),
    industry: industryDeficit,
    park: parkDeficit,
  };
  // The two floors below are the game's own (triage ticks of food, one tick of
  // water): crossing one is not "a bit short", it is the famine band.
  const red: Record<BuildGroup, boolean> = {
    farm: foodTicks < FOOD_TRIAGE_TICKS,
    well: waterTicks < 1,
    housing: false,
    industry: false,
    park: false,
  };
  return { deficit, red };
}

/** 0 = the need is met, 1 = nothing is there. Clamped, and never negative. */
function ratio(value: number, need: number): number {
  if (need <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - value / need));
}

/** The order this tick: the two computed orders are the only ones that read the state. */
function buildOrderFor(state: GameState, order: BuildOrder): BuildGroup[] {
  if (order === "urgency") return urgencyOrder(state);
  if (order === "layered") return layeredOrder(state);
  return BUILD_ORDERS[order];
}

/**
 * Step120 — how the player regards the tool bill. A named value, not a default:
 * `SHIPPED_TUNING` keeps describing the player Steps 085/106-119 measured, and
 * a bench has to be able to rank the gate before anything relies on it.
 *
 *  - `shipped`: the player never reads the bill (the Step119 finding);
 *  - `guard`: keeps the workshops awake for the coming bill and touches
 *    nothing else — the Step120 measurement ELECTED this one;
 *  - `guardAndRung`: the same guard plus the level-3 deferral;
 *  - `rungOnly`: the deferral alone. The last two exist for the ablation and
 *    are measured losers (see the Step120 report §7-8), kept so the finding
 *    stays reproducible instead of living in a paragraph.
 */
export type ToolPolicy = "shipped" | "guard" | "guardAndRung" | "rungOnly";

/**
 * Step120: the policy the 183-game bench elected — the workshop guard alone.
 * Named, like `BEST_MEASURED_TUNING`, rather than made a default: the shipped
 * player must stay the player Steps 085-119 measured, and electing the guard
 * every secondary rung gate that came with it cost the ladder (measured:
 * 0.717 for the guard alone against 0.708 for both).
 */
export const ELECTED_TOOL_POLICY: ToolPolicy = "guard";

/**
 * Step120: how close a bill has to be before the player refuses to let a
 * workshop fall asleep for it.
 *
 * The bill is charged at the START of the tick whose number is a multiple of
 * `WEAR_INTERVAL_TICKS`; the workshops then produce later in that same tick, so
 * a bill that is `eta` ticks away leaves `eta - 1` production ticks. Three is
 * the smallest window that leaves two of them — at one workshop batch of four
 * tools per tick per workshop and the deepest bill the bench produces (~40
 * posts, four workshops) two ticks are 32 tools, i.e. most of a bill. Waking a
 * workshop also staffs it only at the end of the tick, so the window has to
 * hold one more tick than the arithmetic alone asks.
 */
export const TOOL_RESERVE_LEAD_TICKS = 3;

/**
 * Step125 — la politique de placement élue par le banc des 183 parties.
 * Nommée, comme `ELECTED_TOOL_POLICY` : `first` reste disponible pour rejouer
 * le placement des Steps032–124, et le défaut du joueur est celui que la
 * mesure a choisi.
 */
export const ELECTED_DEPOSIT_POLICY: DepositPolicy = "spread";

/**
 * Step128 — le placement de parc élu par le banc des 183 parties : un parc par
 * gisement. `first` reste disponible pour rejouer les Steps032–127, et c'est
 * l'ordre parc/camp (`ParkPriority`, toujours `shipped` par défaut) qui reste
 * expérimental — les deux politiques se sélectionnent séparément.
 */
export const ELECTED_PARK_PLACEMENT: ParkPlacement = "distinct";

/**
 * Step120 — the coming bill, read in the game's own terms. Every field is the
 * law's, never a second recipe: the size and the deadline are
 * `toolReserveTarget` / `ticksUntilToolBill` (the same two the panel prints),
 * and the capacity is `transformingWorkshops` × the law's batch yield, i.e. the
 * workshops that really have wood, staff and a road this tick.
 *
 *  - `short` is the gap the bill will leave (`max(0, bill - stock)`): by law it
 *    is also the number of posts that would rest;
 *  - `capacity` is the most the workshops can add on the next tick, capped by
 *    the gap — 0 means no functional workshop, and then nothing but an older
 *    stock can pay;
 *  - `urgent` is the decision: short AND close enough that the workshops can
 *    still change the outcome.
 *
 * Pure: reads the state, writes nothing, draws nothing.
 */
export interface ToolReserveRead {
  bill: number;
  eta: number | null;
  stock: number;
  short: number;
  capacity: number;
  urgent: boolean;
}

export function readToolReserve(
  state: GameState,
  // Step122: the anticipation window is a parameter of the READING, not a
  // second decision. Default = the Step120 value, so every existing caller and
  // guard keeps its colony; the bench passes 2/3/4/6 and nothing else changes.
  leadTicks: number = TOOL_RESERVE_LEAD_TICKS,
): ToolReserveRead {
  const bill = toolReserveTarget(state);
  const eta = ticksUntilToolBill(state);
  const stock = state.resources.tools;
  const short = Math.max(0, bill - Math.floor(stock));
  const capacity = Math.min(
    transformingWorkshops(state).length * TOOLS_PER_WORKSHOP_BATCH,
    short,
  );
  return {
    bill,
    eta,
    stock,
    short,
    capacity,
    urgent: short > 0 && eta !== null && eta <= leadTicks,
  };
}

/** The shipped player, to the letter: every guard keeps its baseline. */
export const SHIPPED_TUNING: GovernorTuning = {
  workshops: "shipped",
  // 2026-12-04 (Step153, P3) : `getters` passe de `shipped` à `managed`.
  //
  // Ce n'est pas un pin déplacé, c'est la règle du joueur de pierre. Le
  // `shipped` historique reposait la chaîne bois sous le plancher de triage et
  // ne la réveillait JAMAIS : c'était supportable tant que la progression se
  // payait en argent (les impôts rentraient tout seuls), et c'est fatal
  // maintenant qu'elle se paie en bois — la technologie coûte 10/10/12 bois.
  //
  // Mesuré sur le banc (2026-12-04, `playGame`, 600 ticks, arrêt anticipé
  // désactivé) :
  //   - `getters: "shipped"` → pop 12 figée, age 1, 1 techno, 2 bois, eau 0,
  //     le camp et quatre huttes en veille jusqu'au tick 600 ;
  //   - `getters: "managed"` → age 2 au tick 131, pop 14, 3 technos, 68 food,
  //     50 eau, 153 bois. Le reste de la posture ne bouge pas.
  //
  // La règle `managed` est celle que Step107 a déjà mesurée : reposer la chaîne
  // seulement sur un manque STRUCTUREL (production < consommation) et la
  // réveiller ensuite, au lieu de la laisser dormir pour toujours.
  getters: "managed",
  advance: "shipped",
  ordering: "shipped",
};

/**
 * Step113: the budget the PLAYER gets, on the self-play seed (`src/app/boot.ts`:
 * three 240-unit stone piles, and 60 + 40 wood).
 *
 * `SELFPLAY_CONFIG` keeps its 60/60 on purpose — it is the 2026-10 seed every
 * measured line and every pin was recorded on, and moving it would move all of
 * them. A bench that claims to measure the shipped game therefore has to SAY so
 * by spreading these deposits over that config; the learner does (three maps),
 * and the Step113 guard plays exactly this one.
 */
export const SHIPPED_WOOD_DEPOSITS = [
  { x: 5, y: 5, amount: 60 },
  { x: 11, y: 4, amount: 40 },
] as const;
export const SHIPPED_STONE_DEPOSITS = [
  { x: 10, y: 10, amount: 240 },
  { x: 3, y: 12, amount: 240 },
  { x: 13, y: 4, amount: 240 },
] as const;

/** The shipped-budget map on the self-play seed: what the player really plays. */
export const SHIPPED_BENCH_CONFIG: WorldConfig = {
  ...SELFPLAY_CONFIG,
  woodDeposits: [...SHIPPED_WOOD_DEPOSITS],
  stoneDeposits: [...SHIPPED_STONE_DEPOSITS],
};

/**
 * Step113: the best player the learner has measured, kept as a NAMED posture
 * instead of a line of prose. It is not the default — `SHIPPED_TUNING` stays
 * frozen so Steps 085/106/107 keep describing the player they measured — and it
 * is not a proposal about the game: it is the harness's answer to "what would a
 * competent player have done", and the Step113 guard pins that it beats the
 * shipped one on the shipped budget.
 *
 * Three decisions, each one measured by the learner (36 postures × 3 maps):
 *  - `getters: "managed"` — rest the wood chain only on a STRUCTURAL food gap
 *    and wake it again, instead of leaving it asleep forever;
 *  - `residence: "prefer"` — when the slots are full, buy a rung instead of
 *    waiting for a parcel;
 *  - `ordering: "foodFirst"` — farms and wells before beds, so the granary is
 *    paid before the settlement grows into it.
 */
export const BEST_MEASURED_TUNING: GovernorTuning = {
  workshops: "shipped",
  getters: "managed",
  advance: "opportunist",
  ordering: "foodFirst",
};

/**
 * Step114: the player that reads its own colony every tick instead of carrying
 * a sequence in its head. Same three switches Step113 elected, and the only
 * thing that changes is HOW the growth groups are ordered: `urgency` asks what
 * is short right now (`urgencyOrder`) rather than running a list written once.
 *
 * Why it is a named posture and not a new default: `SHIPPED_TUNING` is frozen
 * for the same reason as in Step113 — every pin above it was recorded by
 * playing that exact policy, and a harness decision is not a game decision.
 */
export const ADAPTIVE_TUNING: GovernorTuning = {
  workshops: "shipped",
  getters: "managed",
  advance: "opportunist",
  ordering: "urgency",
};

/**
 * Step115: the same player with the reference hierarchy (see `layeredOrder`).
 * Named rather than made the default for the same reason as every posture
 * above: the bench has to be able to rank it before anything relies on it.
 */
export const LAYERED_TUNING: GovernorTuning = {
  workshops: "shipped",
  getters: "managed",
  advance: "opportunist",
  ordering: "layered",
};

/**
 * Step114: the three measuring maps, exported so a guard and the learner play
 * the SAME three boards instead of two copies of them drifting apart. Each is
 * 16×16 on the shipped budget (Step113), with a different seed and different
 * deposit distances: the shipped layout, a mirror, and a far-corner variant.
 */
export const BENCH_MAPS: { name: string; config: WorldConfig }[] = [
  { name: "base", config: SHIPPED_BENCH_CONFIG },
  {
    name: "mirror",
    config: {
      ...SHIPPED_BENCH_CONFIG,
      seed: "selfplay-mirror",
      // Step154 : le plateau LIVRÉ, pas celui de 2026-10. Step151 a porté le
      // bois du jeu à 120 + 120 ; ces deux cartes étaient restées à 60 + 40,
      // donc elles mesuraient une forêt que le jeu ne distribue plus — et le
      // joueur de pierre, qui dépense maintenant quatre maisons et des fermes
      // de plus pour sa porte, y rasait la forêt avant l'âge 2 (mesuré : zéro
      // planche de t100 à t400 sur `far`, aucun parc possible).
      woodDeposits: [
        { x: 10, y: 5, amount: 120 },
        { x: 4, y: 4, amount: 120 },
      ],
      stoneDeposits: [
        { x: 5, y: 10, amount: 240 },
        { x: 12, y: 12, amount: 240 },
        { x: 2, y: 4, amount: 240 },
      ],
    },
  },
  {
    name: "far",
    config: {
      ...SHIPPED_BENCH_CONFIG,
      seed: "selfplay-far",
      woodDeposits: [
        { x: 3, y: 3, amount: 120 },
        { x: 12, y: 4, amount: 120 },
      ],
      stoneDeposits: [
        { x: 12, y: 12, amount: 240 },
        { x: 11, y: 3, amount: 240 },
        { x: 4, y: 9, amount: 240 },
      ],
    },
  },
];

/**
 * Research order for the automated player (Step071). The three Age-1 techs
 * come first because the Age-1 gate needs three, then the rest of the catalog
 * as money allows — including the two Age-3 sinks, so a run that reaches Age 3
 * actually spends the treasury instead of hoarding it. This is the harness's
 * player policy, not a game rule: the catalog is read from content.
 */
export const TECH_ORDER = [
  "cropRotation",
  "masonry",
  "tradeRoutes",
  "irrigation",
  "deepMining",
  "wheelbarrow",
  "cobbledRoads",
  "winterWheat",
];

function buildable(state: GameState, x: number, y: number, roads: Set<string>): boolean {
  if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) return false;
  const key = cellKey(x, y);
  if (state.world.blockedCells[key] || roads.has(key)) return false;
  if (state.woodDeposits[key] || state.stoneDeposits[key]) return false;
  if (Object.values(state.buildings).some((b) => b.x === x && b.y === y)) return false;
  return true;
}

function countType(state: GameState, type: BuildingType): number {
  return Object.values(state.buildings).filter((b) => b.type === type).length;
}

/**
 * Step152 — food still lying on the foraging grounds. The bench needs it for one
 * decision: gathering feeds a band for a while and then stops, so a competent
 * Stone Age player replaces huts with farms BEFORE the larder is empty. Without
 * this reading the governor is perfectly happy at 11/tick until the grounds run
 * out and the colony dies — measured on the shipped opening (pop 1 at tick 600).
 */
function foodGround(state: GameState): number {
  let total = 0;
  for (const deposit of Object.values(state.foodDeposits)) total += deposit.remaining;
  return total;
}

/**
 * Step125 — how the scripted player picks the deposit it serves.
 *
 * `first` is the behaviour of Steps032–124: the canonical order of the deposit
 * keys (`Object.keys(...).sort()`) and nothing else. `spread` keeps exactly
 * that same order but visits first the deposits that no camp of the same trade
 * serves yet — the policy the 183-game bench elected (`ELECTED_DEPOSIT_POLICY`).
 *
 * Step124 measured what `first` costs: on `far`, `"12,4"` sorts before `"3,3"`
 * (string sort), so both camps settle around the 40-unit pile, the 60-unit one
 * stays untouched, and the second camp takes the only free cell — the one the
 * park used to regrow the first pile from. The preference is a PLAYER rule: no
 * file in `src/` reads it.
 */
export type DepositPolicy = "first" | "spread" | "regrowth-aware";

/**
 * Step127 — l'ordre entre le parc et le second camp, comme politique du joueur.
 *
 * `shipped` est l'ordre de tous les Steps032–126 : les cinq groupes de
 * croissance passent dans l'ordre de la posture, et `park` y est dernier dans
 * les trois ordres écrits. `park-before-camp` hisse l'essai de parc juste
 * DEVANT le groupe `industry`, et seulement quand le second camp est le
 * prochain chantier (`campCap ≥ 2`, un seul camp debout, budget du camp
 * atteint).
 *
 * Une seule variable : les conditions du parc restent celles du parc — la
 * porte de Step074 (`pollution > 25` ou `money > 200`), le plafond de trois
 * parcs, le budget — et la fonction de placement est la même (`first`, appel
 * explicite depuis Step125). Si le parc ne peut pas être payé ou posé, la
 * boucle continue et le camp se construit : le repli est structurel, pas un cas
 * particulier.
 */
export type ParkPriority = "shipped" | "park-before-camp";

/**
 * Step128 — OÙ le parc se pose, politique distincte de l'ordre parc/camp
 * (`ParkPriority`) et du placement des camps (`DepositPolicy`).
 *
 * `first` est le placement de tous les Steps032–127 : ordre canonique des clés
 * de gisement, puis première cellule libre autour (droite, gauche, bas, haut).
 *
 * `distinct` visite d'abord un gisement qu'un **camp** dessert déjà, qu'**aucun
 * parc** ne borde et dont la capacité est positive (la condition de la loi
 * `regrowAdjacent`, lue sur le gisement de bois), puis les gisements desservis
 * sans parc sans ce dernier critère, puis les gisements sans parc, puis l'ordre
 * canonique complet. Le dernier étage est le repli, pas un cas particulier : un
 * parc qui ne trouve rien de mieux se pose là où `first` le posait, donc la
 * politique ne peut jamais empêcher une construction que l'ancienne faisait.
 *
 * Couverture et repousse sont deux lectures différentes, et c'est le point que
 * Step128 devait vérifier : `parkCovers` compte **tout** parc adjacent (même au
 * repos), `depositRegrows` exige un parc **actif**. Un gisement couvert par un
 * parc endormi n'est donc pas régénéré — mais il est couvert, et un second parc
 * n'y changerait rien.
 */
export type ParkPlacement = "first" | "distinct";

/**
 * Step127 — ce que le joueur a construit, et dans quel état il l'a décidé.
 *
 * Lecture seule, prise à la fin du tick où le bâtiment apparaît : le tick, la
 * cellule, l'argent lu au début du tick (les commandes sont passées en premier,
 * donc c'est bien le budget disponible au moment de la décision), les gisements
 * de bois orthogonaux (la seule portée de `extractAdjacent` et de
 * `regrowAdjacent`), l'état de repousse de chacun à cet instant — le critère
 * exact de `depositRegrows` — et la distance de Manhattan au plus proche
 * gisement qui a encore du bois.
 */
export interface BuildEvent {
  tick: number;
  type: "lumberCamp" | "park";
  x: number;
  y: number;
  money: number;
  deposits: string[];
  regrows: boolean[];
  nearestWood: number | null;
}

function recordBuilds(
  state: GameState,
  seen: Set<string>,
  log: BuildEvent[],
  money: number,
): void {
  const woodKeys = Object.keys(state.woodDeposits);
  for (const b of Object.values(state.buildings)) {
    if (b.type !== "lumberCamp" && b.type !== "park") continue;
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    const adjacent = woodKeys.filter((key) => {
      const [dx = 0, dy = 0] = key.split(",").map(Number);
      return Math.abs(b.x - dx) + Math.abs(b.y - dy) === 1;
    });
    let nearestWood: number | null = null;
    for (const key of woodKeys) {
      if ((state.woodDeposits[key]?.remaining ?? 0) <= 0) continue;
      const [dx = 0, dy = 0] = key.split(",").map(Number);
      const d = Math.abs(b.x - dx) + Math.abs(b.y - dy);
      nearestWood = nearestWood === null ? d : Math.min(nearestWood, d);
    }
    log.push({
      // `stepTicks` a déjà avancé l'horloge : le bâtiment a été posé au tick
      // qui vient de s'écouler.
      tick: state.tick - 1,
      type: b.type,
      x: b.x,
      y: b.y,
      money,
      deposits: adjacent,
      regrows: adjacent.map((key) => depositRegrows(state, state.woodDeposits, key)),
      nearestWood,
    });
  }
}

/**
 * A deposit is served when a building of the same trade stands orthogonally
 * next to it — the only position the game extracts from (`extractAdjacent`).
 * An exhausted deposit still counts as served: its entry never leaves the
 * world, and a camp already parked there does not need a twin.
 */
function depositServedBy(state: GameState, key: string, type: BuildingType): boolean {
  const [dx = 0, dy = 0] = key.split(",").map(Number);
  return Object.values(state.buildings).some(
    (b) => b.type === type && Math.abs(b.x - dx) + Math.abs(b.y - dy) === 1,
  );
}

/**
 * Step128 — is this pile already covered by a park? ANY park, awake or resting:
 * the question is whether a second park would stand next to the same pile, not
 * whether the pile grows this tick (`depositRegrows` answers that one, and
 * requires `isActive`).
 */
export function parkCovers(state: GameState, key: string): boolean {
  const [dx = 0, dy = 0] = key.split(",").map(Number);
  return Object.values(state.buildings).some(
    (b) => b.type === "park" && Math.abs(b.x - dx) + Math.abs(b.y - dy) === 1,
  );
}

/**
 * Step128 — the deposit visit order for a PARK, as a pure reading of the state.
 *
 * `first` returns the canonical order byte-for-byte, so every Step032–127
 * caller keeps its cells. `distinct` puts the piles a park can actually be
 * useful on ahead of the ones it would only duplicate:
 *
 *  1. served by a camp, not covered by a park, capacity > 0 (the law's own
 *     condition for `regrowAdjacent`);
 *  2. served by a camp, not covered by a park;
 *  3. not covered by a park;
 *  4. the canonical order (the fallback, which is exactly `first`).
 *
 * Within every tier the order is the canonical key order — no distance, no
 * score, no randomness — every key appears exactly once, and the function is a
 * pure function of the state.
 */
export function parkBuildOrder(
  state: GameState,
  deposits: GameState["woodDeposits"],
  placement: ParkPlacement,
): string[] {
  const canonical = Object.keys(deposits).sort();
  if (placement === "first") return canonical;
  const fresh = canonical.filter((key) => !parkCovers(state, key));
  const served = (key: string): boolean => depositServedBy(state, key, "lumberCamp");
  const growable = (key: string): boolean => (deposits[key]?.capacity ?? 0) > 0;
  const tiers = [
    fresh.filter((key) => served(key) && growable(key)),
    fresh.filter((key) => served(key)),
    fresh,
    canonical,
  ];
  const order: string[] = [];
  for (const tier of tiers) {
    for (const key of tier) if (!order.includes(key)) order.push(key);
  }
  return order;
}

/**
 * Step125 — the deposit visit order, as a pure reading of the state.
 *
 * `first`: canonical key order, byte-for-byte the order Steps032–124 used.
 * `spread`: the unserved deposits in that same canonical order, then the served
 * ones in that same canonical order. No distance, no score, no randomness —
 * every deposit appears exactly once and two runs on the same state must
 * produce the same list.
 *
 * Step126 adds `regrowth-aware` on top of `spread`: a served pile that an
 * active park is already regrowing comes FIRST, because two camps on a pile
 * that grows back is not the same trade as two camps on a pile that does not.
 * When no pile qualifies the list falls back to `spread`'s order exactly, and
 * the tail of every list stays the canonical order (`first`), so a preference
 * that cannot be used never changes the placement.
 */
export function depositBuildOrder(
  state: GameState,
  deposits: GameState["woodDeposits"],
  type: BuildingType,
  policy: DepositPolicy,
): string[] {
  const canonical = Object.keys(deposits).sort();
  if (policy === "first") return canonical;
  const unserved = canonical.filter((key) => !depositServedBy(state, key, type));
  if (policy === "spread") {
    return [...unserved, ...canonical.filter((key) => !unserved.includes(key))];
  }
  // Step126: the regrowth-backed served piles first (canonical among
  // themselves), then `spread`, then the rest of the canonical order.
  const tended = canonical.filter(
    (key) => depositServedBy(state, key, type) && depositRegrows(state, deposits, key),
  );
  const rest = [...unserved, ...canonical.filter((key) => !unserved.includes(key))];
  return [...tended, ...rest.filter((key) => !tended.includes(key))];
}

/**
 * Step126 — is this pile regenerated, in the game's own terms?
 *
 * Three things are true of a regrowing pile and only the third is the answer:
 * a park stands orthogonally next to it (the only reach `regrowAdjacent` has),
 * that park is ACTIVE (`updateEnvironment` skips the rest), and the resource
 * regrows at all — the environment phase writes `state.woodDeposits` and never
 * `state.stoneDeposits`, so a park next to a quarry is decoration. Wood-ness
 * is read on the KEY in `state.woodDeposits`: a cell carries one deposit or
 * none, so a key that holds wood is wood whichever record the caller passed.
 *
 * What this does NOT promise: that the unit lands on this pile this tick.
 * `regrowAdjacent` gives a park's unit to the lowest canonical neighbouring
 * key with room, so a park wedged between two piles feeds one of them first.
 * That is a property of the park's position, not of the pile; a pile with a
 * park beside it is regenerable, and no bench map puts one park between two
 * wood piles (all three have a single 1-cell pile pair far apart).
 */
export function depositRegrows(
  state: GameState,
  deposits: GameState["woodDeposits"],
  key: string,
): boolean {
  const deposit = deposits[key];
  if (!deposit || deposit.capacity <= 0) return false;
  if (!state.woodDeposits[key]) return false;
  const [dx = 0, dy = 0] = key.split(",").map(Number);
  return Object.values(state.buildings).some(
    (b) => b.type === "park" && isActive(b) && Math.abs(b.x - dx) + Math.abs(b.y - dy) === 1,
  );
}

/**
 * Step125 — hoisted out of `playGame` (same body, same order) so the placement
 * rule can be pinned by unit tests. Step124 kept it a closure and could only
 * observe it through 183 played games.
 */
/**
 * Le geste de construction du banc : trouver une cellule libre, éventuellement
 * poser la route qui la dessert, puis bâtir. Écrit ici comme fonction (et non
 * plus comme fermeture de `playGame`) pour que les groupes de croissance
 * puissent s'en servir sans recevoir la boucle entière.
 *
 * Step035: scan free cells in canonical order for the first with a buildable
 * road neighbor. First-free-cell-only deadlocks permanently once that cell's
 * neighbors fill — a real player simply picks another spot. Pairing rule:
 * emergency farm builds stay capped (`farmHeadroom`) so working placement
 * cannot spam farms on exact-balance pinning.
 */
export function tryBuild(
  state: GameState,
  type: BuildingType,
  road: boolean,
  reserve: number,
): boolean {
  if (!stockAllowsPlacement(state, type, road, reserve)) return false;
  const roads = allRoadCells(state.roads);
  const skip = new Set<string>();
  for (;;) {
    let spot: { x: number; y: number };
    try {
      spot = freeCell(state, skip);
    } catch {
      return false;
    }
    if (!road) {
      return applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }).ok;
    }
    const cell = [
      { x: spot.x + 1, y: spot.y },
      { x: spot.x - 1, y: spot.y },
      { x: spot.x, y: spot.y + 1 },
      { x: spot.x, y: spot.y - 1 },
    ].find((c) => buildable(state, c.x, c.y, roads));
    if (!cell) {
      skip.add(cellKey(spot.x, spot.y));
      continue;
    }
    if (!applyCommand(state, { kind: "placeRoads", cells: [cellKey(cell.x, cell.y)] }).ok) return false;
    return applyCommand(state, { kind: "placeBuilding", type, x: spot.x, y: spot.y }).ok;
  }
}

export function tryBuildNearDeposit(
  state: GameState,
  type: BuildingType,
  deposits: GameState["woodDeposits"],
  road: boolean,
  reserve: number,
  depositPolicy: DepositPolicy,
  /** P0 (2026-12-04): a caller that already knows the order (relocation). */
  order?: readonly string[],
): boolean {
  return placeNearDeposit(
    state,
    type,
    order ?? depositBuildOrder(state, deposits, type, depositPolicy),
    road,
    reserve,
  );
}

/**
 * P0 (2026-12-04) — les piles qui ont encore du bois, la plus grosse d'abord.
 *
 * Aucune des politiques de gisement ne lit `remaining` : `first`, `spread` et
 * `regrowth-aware` ne classent que la desserte, pas le contenu. Un joueur qui
 * DÉMÉNAGE son camp doit poser à côté d'une pile vivante, et la plus grosse
 * d'abord — c'est exactement ce que le banc mesurait faux (le camp restait sur
 * la pile vidée, 120 bois intacts à deux cellules).
 *
 * Pur : ordre décroissant de `remaining`, clé canonique en cas d'égalité.
 */
function liveWoodDepositOrder(state: GameState): string[] {
  const remaining = (key: string): number => state.woodDeposits[key]?.remaining ?? 0;
  return Object.keys(state.woodDeposits)
    .filter((key) => remaining(key) > 0)
    .sort((a, b) => remaining(b) - remaining(a) || (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Step128 — the park's own placement call. Same body as the trades (one
 * affordance check, one loop over the order, one fallback: `false`), only the
 * ORDER changes, from `parkBuildOrder`. It never looks at `depositPolicy`: a
 * park extracts nothing, so the camps' preference must not decide its cells by
 * accident.
 */
export function tryBuildPark(
  state: GameState,
  placement: ParkPlacement = "first",
  reserve = 20,
): boolean {
  return placeNearDeposit(
    state,
    "park",
    parkBuildOrder(state, state.woodDeposits, placement),
    false,
    reserve,
  );
}

/**
 * Ce que le banc doit avoir en caisse pour poser `type`, route comprise.
 *
 * Une seule maison pour cette question. Elle était écrite deux fois, et les
 * deux copies avaient divergé : celle-ci facturait encore une route à 5 $ à
 * l'âge 2, en dur, alors que la loi (`roadMoneyCostPerCell`) la rend gratuite
 * jusqu'à l'âge 3 — le banc se refusait des fermes qu'il pouvait payer.
 */
function stockAllowsPlacement(
  state: GameState,
  type: BuildingType,
  road: boolean,
  reserve: number,
): boolean {
  const def = BUILDING_DEFINITIONS[type];
  // Une carte tenue par une techno n'est pas une carte à payer (Step179) :
  // la loi la refuserait APRÈS que le banc a payé sa route, et le banc
  // perdrait de l'argent à chaque tick de tentative. La recherche est une
  // autre action, elle passe quand la techno est payable.
  if (def.requiresTech !== undefined && !state.researchedTechs.includes(def.requiresTech)) {
    return false;
  }
  // Le matériau de l'ÂGE courant (bois en âge de pierre, planches à partir de
  // l'âge 2) : lire la colonne `woodCost` du catalogue facturerait un prix que
  // la commande n'applique plus.
  const material = buildingMaterialCost(type, state.age);
  const roadMoney = road ? roadMoneyCostPerCell(state) : 0;
  // La réserve est un budget en ARGENT : elle ne parle qu'aux prix payés en
  // argent. Tous les prix de bâtiment sont en matériaux (le bois depuis 2026-12-04).
  if (moneyExists(state) && (def.moneyCost > 0 || roadMoney > 0)) {
    if (state.resources.money < def.moneyCost + roadMoney + reserve) return false;
  }
  if (state.resources.wood < material.wood) return false;
  if (state.resources.planks < material.planks || state.resources.water < def.waterCost) return false;
  return true;
}

function placeNearDeposit(
  state: GameState,
  type: BuildingType,
  order: readonly string[],
  road: boolean,
  reserve: number,
): boolean {
  if (!stockAllowsPlacement(state, type, road, reserve)) return false;
  const roads = allRoadCells(state.roads);
  for (const key of order) {
    const parts = key.split(",").map(Number);
    const dx = parts[0] ?? 0;
    const dy = parts[1] ?? 0;
    for (const c of [
      { x: dx + 1, y: dy },
      { x: dx - 1, y: dy },
      { x: dx, y: dy + 1 },
      { x: dx, y: dy - 1 },
    ]) {
      if (!buildable(state, c.x, c.y, roads)) continue;
      if (road) {
        const cell = [
          { x: c.x + 1, y: c.y },
          { x: c.x - 1, y: c.y },
          { x: c.x, y: c.y + 1 },
          { x: c.x, y: c.y - 1 },
        ].find((r) => !(r.x === c.x && r.y === c.y) && buildable(state, r.x, r.y, roads));
        if (!cell) continue;
        if (!applyCommand(state, { kind: "placeRoads", cells: [cellKey(cell.x, cell.y)] }).ok) continue;
      }
      if (applyCommand(state, { kind: "placeBuilding", type, x: c.x, y: c.y }).ok) return true;
    }
  }
  return false;
}

/**
 * P0 (2026-12-04) — the stone-age gesture the bench was missing: **move the
 * camp to the wood**.
 *
 * Measured reason: a camp drains only its four orthogonal neighbours
 * (`extractAdjacent`), the shipped board carries two 120-timber piles, and the
 * scripted player built exactly one camp and left it there — 1 500 ticks ended
 * with the pile at (5,5) drained, 120 timber untouched beside it, 1 technology
 * and Age 1 (`Step151` §9.1.5). A player who cannot move his camp is not a
 * player measuring the stone age.
 *
 * The move uses the domain's own vocabulary: `removeBuilding` (no refund) then
 * a placement next to the biggest LIVE pile (`liveWoodDepositOrder`), with a
 * road cell, paid in timber. Returns whether a camp moved this tick. Off by
 * default in `playGame`, so no existing pin moves until the line is re-measured.
 */
function relocateEmptyCamp(state: GameState, depositPolicy: DepositPolicy): boolean {
  if (!canPay(state, "lumberCamp", { reserve: false })) return false;
  const order = liveWoodDepositOrder(state);
  if (order.length === 0) return false;
  for (const b of Object.values(state.buildings)) {
    if (b.type !== "lumberCamp") continue;
    const servesWood = orthogonalNeighbors(b.x, b.y).some(
      (c) => (state.woodDeposits[cellKey(c.x, c.y)]?.remaining ?? 0) > 0,
    );
    if (servesWood) continue;
    // Le camp ne doit jamais disparaître : on essaie d'abord sur une COPIE, et
    // on ne retire l'ancien que si le nouveau a trouvé sa cellule. Mesuré :
    // sans ce garde-fou, la ligne « joueur compétent » finissait 3 000 ticks
    // avec ZÉRO camp et les deux piles intactes (120 + 120) — la colonie vivait
    // du seul ruissellement du centre, un artefact de banc, pas une mesure.
    const probe = structuredClone(state);
    if (!tryBuildNearDeposit(probe, "lumberCamp", probe.woodDeposits, true, 0, depositPolicy, order)) {
      continue;
    }
    if (!applyCommand(state, { kind: "removeBuilding", id: b.id }).ok) continue;
    return tryBuildNearDeposit(
      state,
      "lumberCamp",
      state.woodDeposits,
      true,
      0,
      depositPolicy,
      order,
    );
  }
  return false;
}

/**
 * Producer/parks rest at high stocks (no maintenance) and wake at low stocks.
 *
 * Exported since Step106: a bench that plays the governor and then keeps
 * playing (the Age-3 pair) has to keep resting and waking the industry too, or
 * it would measure a colony whose woodcutter is asleep for a reason nobody
 * re-checks.
 */
/**
 * Step121 — what the band actually did with the tool guard this call.
 *
 * The Step120 report could only say "the argument was `guard`"; a counter that
 * comes out of the decision itself is the difference between a configured
 * policy and an exercised one. `urgentTicks` is the bill being close enough to
 * short that the guard's condition held, `woken` is the workshops it really put
 * back to work. Both are 0 for `shipped` and for `rungOnly`, by construction.
 */
/**
 * Step123 — quelle borne bois la garde applique quand elle décide combien
 * d'ateliers réveiller.
 *
 *  - `stock` (défaut, inchangé depuis Step120) : `floor(wood / 2)` sur le stock
 *    lu avant le tick ;
 *  - `projected` : la même division, mais sur le budget que la LOI
 *    D'AFFECTATION utilise déjà pour staffer un atelier — stock + coupe
 *    projetée des camps staffés (`projectedExtraction`), la borne haute de
 *    `src/domain/jobs/jobs.ts`. Aucun rendement inventé : c'est la loi du jeu ;
 *  - `gap` : aucune borne bois (le déficit seul), l'ablation qui répond à
 *    « combien d'ateliers de plus la garde demanderait-elle ».
 *
 * Seule la borne de la DÉCISION change ; `producePlanks` continue de nourrir
 * `floor(wood / 2)` ateliers, quoi que la garde ait réveillé.
 */
export type WoodWakeCap = "stock" | "projected" | "gap";

/**
 * Quelles bandes de repos parlent, et dans quel ordre (Step065, Step068,
 * Step084, Step120, Step152). Les cinq règles vivent dans
 * `./selfplay.mothballs.js`, une par fonction ; ce qui reste ici est la seule
 * chose que la découpe devait laisser en place — la composition, et la lecture
 * de la facture d'outils que le gouverneur partage avec sa propre garde.
 *
 * `toolPolicy` : Step120, `shipped` est la bande d'eau, inchangée. `guard` (et
 * ses deux variantes d'ablation) laisse la facture d'outils qui arrive passer
 * devant la bande d'eau pour les ateliers, parce qu'ils sont la seule source
 * d'outils et qu'une facture impayée repose les puits : Step118 a mesuré la
 * boucle fermée (pas d'outils → facture impayée → puits au repos → eau < pop →
 * ateliers endormis → pas d'outils) à `campCap = 2`.
 */
export function manageMothballs(
  state: GameState,
  tuning: GovernorTuning = SHIPPED_TUNING,
  toolPolicy: ToolPolicy = "shipped",
  // Step122: the anticipation window, threaded to `readToolReserve` and to
  // nothing else. Default unchanged (3 ticks).
  toolReserveLeadTicks: number = TOOL_RESERVE_LEAD_TICKS,
  // Step123 : la borne bois de la décision de réveil. Défaut = Step120, donc
  // aucun appelant existant ne bouge.
  woodWakeCap: WoodWakeCap = "stock",
): MothballReport {
  // Step120: the coming bill, and whether the workshops still have time to
  // matter for it. `readToolReserve` is inert below Age 3 and with the law off
  // (bill 0), so nothing above `WEAR_START_AGE` moves.
  const bill =
    toolPolicy === "shipped" ? null : readToolReserve(state, toolReserveLeadTicks);
  const guardWorkshops =
    bill?.urgent === true && (toolPolicy === "guard" || toolPolicy === "guardAndRung");
  return applyMothballBands(state, {
    tuning,
    billShort: bill === null ? null : bill.short,
    guardWorkshops,
    woodWakeCap,
  });
}

/**
 * Save round-trip for a run that advanced an age.
 *
 * Step107: `restingWorkplaces` is transient BY LAW — the tool-wear module
 * recomputes it every tick and the loader starts empty, which wear.test.ts
 * already pins (`loaded.restingWorkplaces` is `{}`). Until now no governed run
 * ever had a workplace resting for tools ON the tick it advanced an age, so a
 * strict `toEqual` never met the difference. A managed industry produces
 * tools, so it does. The comparison clears that one field, and nothing else:
 * a real loss anywhere else still fails.
 */
function expectLosslessIncludingTransient(state: GameState): void {
  const restored = parseSave(serialize(state));
  expect(restored).toEqual({ ...state, restingWorkplaces: {} });
}

function checkInvariants(state: GameState): void {
  for (const k of ["food", "water", "money", "wood", "stone", "planks"] as const) {
    const v = state.resources[k];
    if (!Number.isFinite(v) || v < 0) throw new Error("resource invariant: " + k + "=" + v);
  }
  if (!Number.isFinite(state.pollution) || state.pollution < 0 || state.pollution > 100) {
    throw new Error("pollution invariant: " + state.pollution);
  }
  if (state.population < 0) throw new Error("population invariant");
  for (const [key, d] of Object.entries(state.woodDeposits)) {
    if (d.remaining < 0 || d.remaining > d.capacity) throw new Error("wood deposit invariant: " + key);
  }
  for (const [key, d] of Object.entries(state.stoneDeposits)) {
    if (d.remaining < 0) throw new Error("stone deposit invariant: " + key);
  }
}

interface PlayResult {
  state: GameState;
  phases: string[];
  traj: string[];
  /**
   * Step116 — the state the mark is read from: the last tick BEFORE a bill
   * lands (`WEAR_INTERVAL_TICKS`, the D7 clock).
   *
   * Why this exists: the budget is 2 400 ticks and 2 400 % 20 = 0, so the
   * state handed back used to be sampled the instant the tool bill had just
   * been charged. `tools` read the post-bill stock and `industry` saw ~40
   * workplaces resting, i.e. the mark judged the colony at the one tick in
   * twenty where it is poorest. Measured on `base`: the mark read `tools 0/8`
   * and `industry 6/6` (active buildings) while `tools` had been refilled the
   * tick before and one workshop in four was staffed. The bill is still the
   * game's law and its magnitude is reported — it is just not the instant the
   * colony is judged on.
   */
  markState: GameState;
  /**
   * Step121 — the tool guard, counted where it decides. `urgentTicks` counts the
   * ticks the bill was close enough to be short (`readToolReserve().urgent`),
   * `woken` the workshops the guard put back to work. A pass whose 183 lines
   * all carry `toolPolicy: "guard"` and zero here would mean the policy was
   * configured but never exercised.
   */
  guard: {
    urgentTicks: number;
    woken: number;
    /** Step123 — les ticks où le bois, et non le déficit, a borné le réveil. */
    capBindingTicks: number;
    /** Step123 — ateliers interdits par le plafond, cumulés sur ces ticks. */
    prevented: number;
    /** Step123 — plus petit `floor(wood / 2)` vu sur un tick contraignant. */
    minWoodCapShops: number | null;
    /** Step123 — plus grand déficit d'ateliers demandé par la garde. */
    maxGapShops: number;
  };
  /** Step122 — the window this run really used, read back from the argument. */
  toolReserveLeadTicks: number;
  /** Step123 — la borne bois que la garde a vraiment lue (relue de l'argument). */
  woodWakeCap: WoodWakeCap;
  /** Step125 — la politique de placement des gisements que la partie a lue. */
  depositPolicy: DepositPolicy;
  /** Step127 — l'ordre parc/camp que la partie a vraiment lu. */
  parkPriority: ParkPriority;
  /** Step128 — le placement de parc que la partie a vraiment lu. */
  parkPlacement: ParkPlacement;
  /** P0 (2026-12-04) — le joueur déménage-t-il son camp ? Relu de l'argument. */
  relocateCamp: boolean;
}

/**
 * Step167 P5 : où le gouverneur pose son Centre sur une carte vide.
 *
 * One deterministic site, so every measurement of the village start plays the
 * same board: the free, non-deposit cell that minimises the distance to the
 * nearest foraging ground PLUS the pattern to the nearest wood deposit, ties
 * broken by row then column. The Center is free and operational from the pose
 * (Step167 P1), and placing it also seeds the grounds the player will eat from.
 *
 * "Stratégique" is the owner's word for this: the village must reach food
 * before anything else, because the five offered colonists eat from tick 1.
 */
/**
 * Step167 P5 : les lits que la colonie aura quand l'âge monte d'un cran.
 *
 * `writeResidenceLevels` écrit le niveau de l'âge sur chaque maison, donc la
 * montée n'ajoute rien : elle transforme tous les lits existants d'un coup
 * (4 → 5 à l'âge 2, 5 → 6 à l'âge 3). C'est ce nombre-là que les puits doivent
 * couvrir AVANT la porte, pas les bouches du moment.
 */
function bedsAfterRise(state: GameState): number {
  const level = Math.min(state.age + 1, maxResidenceLevel());
  const housing = residenceLevelDefinition(level)?.housing ?? 0;
  return Object.values(state.buildings).filter((b) => b.type === "residence" && isActive(b)).length * housing;
}

function placeStartingCenter(state: GameState): void {
  const grounds = Object.keys(state.foodDeposits);
  const wood = Object.keys(state.woodDeposits);
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const key = `${x},${y}`;
      if (state.world.blockedCells[key]) continue;
      if (state.woodDeposits[key] || state.stoneDeposits[key] || state.foodDeposits[key]) continue;
      const toFood = nearestDistance(grounds, x, y);
      const toWood = nearestDistance(wood, x, y);
      const score = toFood + toWood;
      if (!best || score < best.score || (score === best.score && (y < best.y || (y === best.y && x < best.x)))) {
        best = { x, y, score };
      }
    }
  }
  if (!best) throw new Error("the village board has no free cell for the Center");
  const result = applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: best.x, y: best.y });
  if (!result.ok) throw new Error("the Center was refused: " + result.reason);
}

function nearestDistance(cells: string[], x: number, y: number): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const cell of cells) {
    const [cx, cy] = cell.split(",").map(Number);
    nearest = Math.min(nearest, Math.abs((cx ?? 0) - x) + Math.abs((cy ?? 0) - y));
  }
  return nearest === Number.POSITIVE_INFINITY ? 0 : nearest;
}

/**
 * Les réglages d'une partie jouée par le banc : 24 valeurs NOMMÉES en un objet.
 *
 * Elles étaient 24 paramètres POSITIONNELS, appelés ainsi trente-cinq fois dans
 * treize fichiers : `playGame(-1, false, 240, 86, false, undefined, config,
 * 1500, 1, 4, "conditional-wood", undefined, "never", tuning, ...)`. Une
 * inversion de deux positions ne cassait rien bruyamment : elle changeait
 * seulement le résultat d'une mesure, c'est-à-dire ce que le banc rapporte.
 * Chaque champ porte le commentaire qui explique POURQUOI il existe.
 */
export interface PlayOptions {
  /** Tick de la crise de trésorerie (0 $, 8 food). -1 = jamais. */
  crisisAt?: number;
  /** S'arrêter dès la boucle MVP prouvée : âge 2 ET pop 12. */
  stopEarly?: boolean;
  /** Cap de logements pendant l'âge 1 (avant `growthCap`). */
  housingCap?: number;
  /** Step035 : cap de logements après l'âge 2. Absent = `housingCap`. */
  growthCap?: number;
  /** Step047 : les événements contrôlés (`frequent` = pire récurrence). */
  events?: false | EventFrequency;
  /** Lecture par tick, hors décision (traces de banc). */
  onTick?: (state: GameState) => void;
  /** Plateau joué. Défaut : `SELFPLAY_CONFIG`, le plateau du jeu. */
  config?: WorldConfig;
  /** ADR atelier (2026-11-20) : une longue passe a besoin d'un horizon long. */
  tickBudget?: number;
  /** Référence workforce-allocation : UN camp et QUATRE ateliers. */
  campCap?: number;
  workshopCap?: number;
  /** W1 : la loi d'allocation industrielle (`conditional-wood` = officielle). */
  policy?: IndustryAllocationPolicy;
  /** W1-C1 : enregistrement des flux par tick (lecture seule). */
  flows?: TickFlows;
  /** Step107 : la posture du joueur (ateliers, extracteurs, ordre, avance). */
  tuning?: GovernorTuning;
  /** Step120 : le joueur lit-il la facture d'outils qui arrive ? */
  toolPolicy?: ToolPolicy;
  /** Step122 : la fenêtre d'anticipation de cette garde. */
  toolReserveLeadTicks?: number;
  /** Step123 : ce qui borne le réveil des ateliers (`stock` = le bois). */
  woodWakeCap?: WoodWakeCap;
  /** Step125 : où le joueur va chercher le gisement (`spread` = élu). */
  depositPolicy?: DepositPolicy;
  /** Step127 : l'ordre entre le parc et le second camp. */
  parkPriority?: ParkPriority;
  /** Step128 : où le parc se pose. */
  parkPlacement?: ParkPlacement;
  /** Step127 : trace des constructions (lecture seule, hors décision). */
  buildTrace?: BuildEvent[];
  /** Piste argent (2026-12-04) : ouvrir la chaîne du bois avant de banquer. */
  preGateChain?: boolean;
  /** `grow` : pas de banque du tout (joueur « la colonie d'abord »). */
  bankingRule?: "shipped" | "grow";
  /** P0 : le joueur déménage son camp quand sa pile est morte. */
  relocateCamp?: boolean;
  /**
   * Step167 P5 : le plateau de départ. `d2` = la colonie livrée depuis Step021
   * (le banc historique) ; `village` = la carte vide de Step167, où le joueur
   * pose lui-même son Centre. Défaut `d2`, donc aucun appelant existant ne bouge.
   */
  opening?: "d2" | "village";
  /**
   * Plafond d'âge, pour un banc qui veut RESTER dans un âge au lieu de
   * traverser le jeu. `undefined` (défaut) garde la politique du joueur —
   * `village` joue les trois âges ; `1` tient l'âge 1 indéfiniment, ce qu'il
   * faut pour mesurer l'économie de départ sur la longueur.
   */
  advanceCeiling?: number;
}

/** Les compteurs de la garde outil, tenus là où la décision est prise. */
function runMothballs(
  state: GameState,
  tuning: GovernorTuning,
  toolPolicy: ToolPolicy,
  toolReserveLeadTicks: number,
  woodWakeCap: WoodWakeCap,
  guard: PlayResult["guard"],
): void {
    const mothballs = manageMothballs(state, tuning, toolPolicy, toolReserveLeadTicks, woodWakeCap);
    if (mothballs.guardUrgent) guard.urgentTicks += 1;
    guard.woken += mothballs.guardWoken;
    if (mothballs.guardCapBinding) {
      guard.capBindingTicks += 1;
      guard.prevented += mothballs.guardPrevented;
      guard.minWoodCapShops =
        guard.minWoodCapShops === null
          ? mothballs.guardWoodCapShops
          : Math.min(guard.minWoodCapShops, mothballs.guardWoodCapShops);
    }
    guard.maxGapShops = Math.max(guard.maxGapShops, mothballs.guardGapShops);

    // Step031: storage pressure — a pinned stock means the surplus
    // engine outgrew capacity (farm rest thresholds and project buffers
    // assume headroom). The player answer is a warehouse; the governor
    // builds up to 4 (each +50/50, industry-gated via 2 planks).
}

/** Ce que le joueur lit de la colonie ce tick — une seule passe, nommée. */
interface TurnReadings {
  capNow: number;
  banking: boolean;
  foodPinned: boolean;
  waterPinned: boolean;
  reserve: ReturnType<typeof planFoodReserve>;
  structuralFoodGap: boolean;
  farmHeadroom: boolean;
  campCapNow: number;
}

/** Les lectures du tick : une par question, une seule fois. */
interface TurnOptions {
  housingCap: number;
  growthCap?: number;
  age2Seen: boolean;
  bankingRule: "shipped" | "grow";
  opening: "d2" | "village";
  campCap: number;
}

function readTurn(state: GameState, o: TurnOptions): TurnReadings {
  return {
    capNow: readHousingCap(o),
    banking: readBanking(state, o),
    ...readFoodPressure(state),
    campCapNow:
      o.opening === "village" ? Math.max(o.campCap, Math.ceil(state.population / 10)) : o.campCap,
  };
}

/**
 * Step035: phased housing cap — run the proven early path (Age 1 to Age 2),
 * then open growth. Undefined growthCap = legacy behavior.
 */
function readHousingCap(o: TurnOptions): number {
  return o.growthCap !== undefined && o.age2Seen ? o.growthCap : o.housingCap;
}

/**
 * Step031: storage pressure — a pinned stock means the surplus engine
 * outgrew capacity (farm rest thresholds and project buffers assume
 * headroom). The player answer is a warehouse; the governor builds up to 4
 * (each +50/50, industry-gated via 2 planks).
 *
 * Step068: the reserve plan also answers the storage question — when the
 * target reserve does not fit the granary, storage is a food decision.
 *
 * Step035 (farm headroom) — emergency farms respect the same staffing-ratio
 * ceiling as normal builds: above ceil(pop/2)+1 a new farm cannot be staffed
 * (workers are the constraint — Step022 triage doctrine) and only adds upkeep.
 * Without the cap, exact-balance pinning (food stuck at 0 with production ==
 * consumption) spams farms forever once placement works, diluting staffing
 * until wells go dry.
 */
function readFoodPressure(
  state: GameState,
): Pick<TurnReadings, "foodPinned" | "waterPinned" | "reserve" | "structuralFoodGap" | "farmHeadroom"> {
  const pop = state.population;
  const reserve = planFoodReserve(state);
  return {
    foodPinned: state.resources.food >= foodCapacity(state) - 1,
    waterPinned: state.resources.water >= waterCapacity(state) - 1,
    reserve,
    structuralFoodGap: state.resources.food < reserve.triageFloor && foodProductionPerTick(state) < pop,
    farmHeadroom:
      countType(state, "farm") < reserve.farms && countType(state, "farm") < Math.ceil(pop / 2) + 1,
  };
}

/**
 * Bank phase: at pop>=10 with a living colony, stop expanding and bank 400 for
 * the back-to-back tech run (tre200 must hold at advance).
 *
 * Piste argent (2026-12-04) : `bankingRule: "grow"` éteint la banque pour
 * mesurer la colonie qui se construit d'abord.
 * 2026-12-04 : l'argent n'existe pas à l'âge 1 (`MONEY_START_AGE`), donc il n'y
 * a rien à banquer — une consigne « garder 400 $ pour la course aux
 * technologies » gèlerait la colonie de pierre, qui paie tout en bois.
 */
function readBanking(state: GameState, o: TurnOptions): boolean {
  return (
    o.bankingRule === "shipped" &&
    moneyExists(state) &&
    state.population >= 10 &&
    state.researchedTechs.length < 3 &&
    state.resources.money < 400
  );
}

/** Les postures d'une passe, lues une fois par appel. */
interface TurnContext {
  opening: "d2" | "village";
  preGateChain: boolean;
  campCap: number;
  workshopCap: number;
  tuning: GovernorTuning;
  parkPriority: ParkPriority;
  parkPlacement: ParkPlacement;
  depositPolicy: DepositPolicy;
  relocateCamp: boolean;
  advanceCeiling?: number;
}

/**
 * Les actions du tick, dans l'ordre : la première qui réussit gagne.
 *
 * Le noyau fixe (famine, atelier de la banque, recherche, entrepôt) passe
 * avant les cinq groupes de croissance, dont l'ordre vient de la posture. Tout
 * ce qui DÉCIDE est ici ; `playGame` ne fait plus que composer lecture, garde,
 * action, tick, porte.
 */
function buildActions(
  state: GameState,
  r: TurnReadings,
  o: TurnContext,
): Array<[boolean, () => boolean]> {
  // P0 (2026-12-04) : le camp suit le bois. Sans cette ligne, le joueur de
  // pierre reste sur une pile morte — ce que le banc des Steps 032–151
  // faisait, et ce que §9.1.5 du dossier Step151 a mesuré.
  if (o.relocateCamp) relocateEmptyCamp(state, o.depositPolicy);
  // Step153 (P3) : les mains rendues par une hutte morte vont à la chaîne.
  retireDeadHuts(state);
  return [...coreActions(state, r, o), ...growthActions(state, r, o)];
}

/**
 * Priority list, first SUCCESSFUL action wins the tick: the fixed core
 * (emergency food, the banking path, research, workshops, warehouses).
 */
function coreActions(
  state: GameState,
  r: TurnReadings,
  o: TurnContext,
): Array<[boolean, () => boolean]> {
  const { banking, foodPinned, waterPinned, reserve, structuralFoodGap, farmHeadroom } = r;
  return [
    [banking && structuralFoodGap && farmHeadroom, () => tryBuild(state, "farm", true, 0)],
    [
      banking && countType(state, "workshop") < 2 && canPay(state, "workshop", { moneyFloor: 50 }),
      () => tryBuild(state, "workshop", true, 0),
    ],
    [!banking && structuralFoodGap && farmHeadroom, () => tryBuild(state, "farm", true, 0)],
    // Piste argent (2026-12-04) : la chaîne avant la banque. Le camp n'est
    // jamais interdit par la banque quand cette passe le demande, parce que
    // c'est la seule construction dont le produit (2 bois/tick) devient de
    // l'argent par le bonus de débit (`COMMERCE_PER_PLANK_PRODUCED_PER_TICK`)
    // au lieu d'être un coût d'entretien de plus. Il passe devant la
    // recherche : c'est tout l'objet de la mesure.
    [
      banking &&
        o.preGateChain &&
        countType(state, "lumberCamp") < o.campCap &&
        canPay(state, "lumberCamp", { reserve: false }),
      () => tryBuildNearDeposit(state, "lumberCamp", state.woodDeposits, true, 20, o.depositPolicy),
    ],
    [!banking, () => researchAction(state)],
    [
      !banking &&
        countType(state, "workshop") < o.workshopCap &&
        canPay(state, "workshop", { moneyFloor: 50 }),
      () => tryBuild(state, "workshop", true, 0),
    ],
    [
      !banking &&
        (foodPinned ||
          waterPinned ||
          (reserve.capacityShort && reserve.autonomy < reserve.targetTicks * 0.8)) &&
        countType(state, "warehouse") < 4 &&
        canPay(state, "warehouse", { moneyFloor: 60 }),
      () => tryBuild(state, "warehouse", false, 20),
    ],
  ];
}

/**
 * La recherche, du plus ancien au plus récent.
 *
 * Age still gates a technology, and the player keeps a building budget:
 * research comes after the warehouses and farms it can still afford (measured:
 * a 40-unit buffer spent the granary's warehouse and left the endgame granary
 * 7 units under target). Age 1 (2026-12-04): the price is TIMBER, and the 200
 * money buffer only exists once money does. A stone-age player buys the
 * technology with the wood he felled, so the check reads woodCost.
 */
function researchAction(state: GameState): boolean {
  for (const tech of TECH_ORDER) {
    const def = TECH_DEFINITIONS[tech];
    if (!def || state.researchedTechs.includes(tech)) continue;
    if (def.age > state.age) continue;
    const priced = !moneyExists(state)
      ? state.resources.wood >= def.woodCost
      : state.resources.wood >= def.woodCost && state.resources.money >= def.cost + 200;
    if (!priced) continue;
    if (applyCommand(state, { kind: "researchTech", techId: tech }).ok) return true;
  }
  return false;
}

/** Les cinq groupes de croissance, dans l'ordre de la posture. */
function growthActions(
  state: GameState,
  r: TurnReadings,
  o: TurnContext,
): Array<[boolean, () => boolean]> {
  return growthFront(state, r, o, growthPlan(state, r, o));
}

/** Ce qu'un joueur de pierre peut se permettre — une règle, un fichier. */
function growthPlan(
  state: GameState,
  r: TurnReadings,
  o: TurnContext,
): ReturnType<typeof growthGroups> {
  const growthDeps: GrowthDeps = {
    count: (type) => countType(state, type),
    build: (type, road, reserve) => tryBuild(state, type, road, reserve),
    buildNearDeposit: (type, deposits, road, reserve) =>
      tryBuildNearDeposit(state, type, deposits, road, reserve, o.depositPolicy),
    buildPark: () => tryBuildPark(state, o.parkPlacement),
    foodGround: () => foodGround(state),
  };
  return growthGroups({
    deps: growthDeps,
    state,
    banking: r.banking,
    capNow: r.capNow,
    reserve: r.reserve,
    campCap: r.campCapNow,
    // Step167 P5 : le village prépare l'eau de la marche que la porte d'âge va
    // ouvrir. Hors village, `bedsAhead` reste la capacité du moment : c'est la
    // porte du PARC, et la changer achèterait quatre parcs au tick 11 sur D2
    // (mesuré). L'eau, elle, lit `waterBeds` sur les deux plateaux depuis
    // Step167-bis : les maisons dorment quatre lits (puis cinq à l'âge 2),
    // donc une ligne qui vise la capacité du moment s'arrête à 7 puits quand
    // la porte en exige 8 (`wells × 10 > 70`) et reste en âge 1 pour toujours
    // (mesuré : 56 bouches, 100 %, 600 ticks, aucune porte).
    bedsAhead: o.opening === "village" ? bedsAfterRise(state) : housingCapacity(state),
    waterBeds: bedsAfterRise(state),
  });
}

/**
 * Step108: the growth list is now five named groups so the ORDER becomes a
 * posture a bench can vary (see `BUILD_ORDERS`). The groups are the same
 * entries, in the same conditions, as the flat list Step106 shipped; only
 * their sequence moves, and `shipped` is that sequence.
 *
 * Step114: `urgency` re-reads the colony every tick (see `buildOrderFor`).
 * Step127: `park-before-camp` glisse l'essai de parc devant le groupe
 * `industry`, sans toucher l'ordre de la posture ni les conditions : le parc
 * passe devant le second camp, rien d'autre ne bouge. OÙ il se présente est
 * `planOrder` (selfplay.growth.ts), pour que la décision se pin sur un état
 * construit au lieu d'une partie entière.
 *
 * Step106: a rung before a parcel. Both give exactly one slot; the rung costs
 * stone (and later tools) and no plank, the parcel costs a plank and a cell.
 * Gated on the colony actually being short of slots, so it never spends stone
 * the opening needs. `planksShort` asks the same question from the other side:
 * the ladder only exists for a colony that cannot pay a parcel, which is what
 * makes it insurance rather than a second price list.
 */
function growthFront(
  state: GameState,
  _r: TurnReadings,
  o: TurnContext,
  growth: ReturnType<typeof growthGroups>,
): Array<[boolean, () => boolean]> {
  const group = (name: BuildGroup) => groupOf(growth, name);
  return planOrder(
    buildOrderFor(state, o.tuning.ordering),
    {
      parkPriority: o.parkPriority,
      parkGate: growth.parkGate,
      secondCampNext: growth.secondCampNext,
    },
    // Step167 P5 : le village hisse le puits quand ses puits ne couvrent plus
    // ses bouches. Hors village, la ligne est fausse et les pins des
    // Steps032–166 gardent leur ordre daté.
    o.opening === "village" &&
      countType(state, "well") * nominalWaterPerWell(state) < state.population,
  ).flatMap((entry) => {
    if (entry === "parkHoist") {
      return [[true, () => tryBuildPark(state, o.parkPlacement)] as [boolean, () => boolean]];
    }
    if (entry === "wellHoist") return group("well");
    return group(entry);
  });
}

/** La porte d'âge, si le joueur peut la tenir : rend les marques, dans l'ordre. */
function advanceDoor(state: GameState, o: TurnContext): string[] {
  const mayAdvance =
    o.advanceCeiling === undefined
      ? o.opening === "village" || o.tuning.advance === "opportunist"
        ? state.age < 3
        : state.age === 1
      : state.age < o.advanceCeiling;
  // Step167 P5 : on ne franchit pas une porte qu'on ne tiendra pas. L'âge
  // suivant écrit un niveau de plus sur TOUTES les maisons (4 → 5 lits à
  // l'âge 2), donc les bouches gagnées arrivent d'un coup : le joueur attend
  // que les puits couvrent les lits qui vont s'ouvrir.
  const nextAgeBeds = bedsAfterRise(state);
  const waterHoldsNextAge =
    countType(state, "well") * nominalWaterPerWell(state) > nextAgeBeds;
  // Step167 P5 : la même règle vaut pour le CONFORT. L'âge 3 demande un parc
  // par dix habitants ; sans ce garde-fou, mesuré sur la carte vide, le
  // village franchit la porte au tick 79 avec trois parcs pour 84 bouches et
  // sa barre tombe à 0 % au tick suivant.
  const parks = countType(state, "park");
  const parksHoldNextAge =
    state.age + 1 < 3 ||
    parks * state.rules.needs.comfortPopulationPerPark >= nextAgeBeds;
  if (!canAdvanceAge(state) || !mayAdvance || !waterHoldsNextAge || !parksHoldNextAge) {
    return [];
  }
  mustOk(applyCommand(state, { kind: "advanceAge" }));
  return state.age >= 3 ? ["ready", "age2", "age3"] : ["ready", "age2"];
}

/** La ligne de trace, une sur dix (et les six premiers ticks). */
function recordTrajectory(state: GameState, traj: string[]): void {
  if (state.tick % 150 !== 0 && state.tick > 6) return;
  traj.push(
    `t${state.tick} pop${state.population} money${Math.floor(state.resources.money)} ` +
      `food${Math.floor(state.resources.food)} water${Math.floor(state.resources.water)} ` +
      `wood${Math.floor(state.resources.wood)} planks${Math.floor(state.resources.planks)} ` +
      `shops${countType(state, "workshop")} techs${state.researchedTechs.length} age${state.age} bldgs${Object.keys(state.buildings).length}`,
  );
}

/**
 * La boucle MVP prouvée : âge 2 ET pop 12 (Step153 : les DEUX marques, pas
 * l'une ou l'autre). Le village mesure sa porte d'âge 1 et s'arrête là
 * (Step167 : « on se concentre uniquement sur l'âge 1 »).
 */
function closeRun(
  state: GameState,
  stopEarly: boolean,
  opening: "d2" | "village",
  seen: Set<string>,
): boolean {
  const villageDone = stopEarly && opening === "village" && seen.has("ready");
  const mvpDone = stopEarly && seen.has("pop12") && seen.has("age2");
  if (!villageDone && !mvpDone) return false;
  expectLosslessIncludingTransient(state);
  return true;
}

/** Les options résolues : chaque défaut appliqué une fois, au même endroit. */
interface ResolvedOptions {
  crisisAt: number;
  stopEarly: boolean;
  housingCap: number;
  growthCap: number | undefined;
  events: false | EventFrequency;
  onTick: ((state: GameState) => void) | undefined;
  config: WorldConfig;
  tickBudget: number;
  campCap: number;
  workshopCap: number;
  policy: IndustryAllocationPolicy;
  flows: TickFlows | undefined;
  tuning: GovernorTuning;
  toolPolicy: ToolPolicy;
  toolReserveLeadTicks: number;
  woodWakeCap: WoodWakeCap;
  depositPolicy: DepositPolicy;
  parkPriority: ParkPriority;
  parkPlacement: ParkPlacement;
  buildTrace: BuildEvent[] | undefined;
  preGateChain: boolean;
  opening: "d2" | "village";
  advanceCeiling: number | undefined;
  bankingRule: "shipped" | "grow";
  relocateCamp: boolean;
}

/**
 * Les défauts de la passe, appliqués une seule fois et documentés ici.
 *
 * `bankingRule` suit l'ouverture : le village de Step167 n'a plus rien à
 * banquer, ses portes d'âge ne demandent plus une technologie, donc la course à
 * la recherche ne mène nulle part (mesuré : avec `shipped`, le banc monte
 * quatre ateliers pour la banque, la pollution atteint 64 et le village meurt
 * d'air ; avec `grow`, il tient 70 bouches à 100 %, plan §14.3).
 */
function resolveOptions(options: PlayOptions): ResolvedOptions {
  const opening = options.opening ?? "d2";
  return {
    crisisAt: options.crisisAt ?? -1,
    stopEarly: options.stopEarly ?? true,
    housingCap: options.housingCap ?? 14,
    growthCap: options.growthCap,
    events: options.events ?? false,
    onTick: options.onTick,
    config: options.config ?? SELFPLAY_CONFIG,
    tickBudget: options.tickBudget ?? SELFPLAY_TICK_BUDGET,
    campCap: options.campCap ?? 1,
    workshopCap: options.workshopCap ?? 4,
    policy: options.policy ?? "conditional-wood",
    flows: options.flows,
    tuning: options.tuning ?? SHIPPED_TUNING,
    toolPolicy: options.toolPolicy ?? "shipped",
    toolReserveLeadTicks: options.toolReserveLeadTicks ?? TOOL_RESERVE_LEAD_TICKS,
    woodWakeCap: options.woodWakeCap ?? "stock",
    depositPolicy: options.depositPolicy ?? ELECTED_DEPOSIT_POLICY,
    parkPriority: options.parkPriority ?? "shipped",
    parkPlacement: options.parkPlacement ?? ELECTED_PARK_PLACEMENT,
    buildTrace: options.buildTrace,
    preGateChain: options.preGateChain ?? false,
    opening,
    advanceCeiling: options.advanceCeiling,
    bankingRule: options.bankingRule ?? (opening === "village" ? "grow" : "shipped"),
    relocateCamp: options.relocateCamp ?? true,
  };
}

/** L'état d'une passe : ce que la boucle lit et ce qu'elle rapporte. */
interface Run {
  state: GameState;
  seenBuilds: Set<string>;
  phases: string[];
  guard: PlayResult["guard"];
  seen: Set<string>;
  traj: string[];
  markTick: number;
  markState: GameState | undefined;
}

function openRun(o: ResolvedOptions): Run {
  const state = createInitialState(o.config, o.opening === "village" ? { opening: o.opening } : {});
  if (o.opening === "village") placeStartingCenter(state);
  if (o.events) {
    // Step047 guard: the documented governor doctrine must survive the
    // controlled events (frequent cursor = worst recurrence in budget).
    const configured = applyCommand(state, { kind: "configureEvents", enabled: true, frequency: o.events });
    if (!configured.ok) throw new Error("events configuration failed");
  }
  // Step116: the tick the mark is read from — the last one before a bill. A
  // budget that already lands off the bill clock is marked on its own last
  // tick, so the rule never walks backwards without a reason.
  let markTick = o.tickBudget - 1;
  if (markTick > 0 && markTick % WEAR_INTERVAL_TICKS === 0) markTick -= 1;
  return {
    state,
    seenBuilds: new Set<string>(),
    phases: [],
    guard: {
      urgentTicks: 0,
      woken: 0,
      capBindingTicks: 0,
      prevented: 0,
      minWoodCapShops: null as number | null,
      maxGapShops: 0,
    },
    seen: new Set<string>(),
    traj: [],
    markTick,
    markState: undefined,
  };
}

/** Une marque ne compte qu'une fois, mais garde le tick de sa première lecture. */
function markPhase(run: Run, name: string): void {
  if (run.seen.has(name)) return;
  run.seen.add(name);
  run.phases.push(name + "@" + run.state.tick);
}

/** La boucle d'un tick : lire, garder, agir, avancer, tracer, franchir, s'arrêter. */
function playTicks(run: Run, o: ResolvedOptions): void {
  const { state } = run;
  const turn: TurnContext = {
    opening: o.opening,
    preGateChain: o.preGateChain,
    campCap: o.campCap,
    workshopCap: o.workshopCap,
    tuning: o.tuning,
    parkPriority: o.parkPriority,
    parkPlacement: o.parkPlacement,
    depositPolicy: o.depositPolicy,
    relocateCamp: o.relocateCamp,
    advanceCeiling: o.advanceCeiling,
  };
  for (let t = 0; t < o.tickBudget; t++) {
    if (t === o.crisisAt) {
      state.resources.money = 0;
      state.resources.food = 8;
    }
    const money = state.resources.money;
    const readings = readTurn(state, {
      housingCap: o.housingCap,
      growthCap: o.growthCap,
      age2Seen: run.seen.has("age2"),
      bankingRule: o.bankingRule,
      opening: o.opening,
      campCap: o.campCap,
    });
    runMothballs(state, o.tuning, o.toolPolicy, o.toolReserveLeadTicks, o.woodWakeCap, run.guard);
    for (const [cond, act] of buildActions(state, readings, turn)) {
      if (cond && act()) break;
    }
    stepTicks(state, 1, o.flows, o.policy);
    checkInvariants(state);
    if (o.buildTrace) recordBuilds(state, run.seenBuilds, o.buildTrace, money);
    if (state.tick === run.markTick) run.markState = structuredClone(state);
    o.onTick?.(state);
    recordTrajectory(state, run.traj);
    if (state.population >= 12) markPhase(run, "pop12");
    const door = advanceDoor(state, turn);
    for (const name of door) markPhase(run, name);
    if (door.length > 0) expectLosslessIncludingTransient(state);
    if (closeRun(state, o.stopEarly, o.opening, run.seen)) {
      markPhase(run, "save-mid");
      break;
    }
  }
}

/** Le résultat de la passe : l'état, les marques, la trace, l'état marqué. */
function snapshot(run: Run, o: ResolvedOptions): PlayResult {
  // One clone per run, taken on `markTick`; a zero budget never reaches it and
  // falls back to the state it has.
  return {
    state: run.state,
    phases: run.phases,
    traj: run.traj,
    markState: run.markState ?? run.state,
    guard: run.guard,
    toolReserveLeadTicks: o.toolReserveLeadTicks,
    woodWakeCap: o.woodWakeCap,
    depositPolicy: o.depositPolicy,
    parkPriority: o.parkPriority,
    parkPlacement: o.parkPlacement,
    relocateCamp: o.relocateCamp,
  };
}

/**
 * Une partie du joueur de référence, une décision par tick.
 *
 * Les options et leurs défauts sont `PlayOptions` et `resolveOptions` ; ce que
 * le tick lit, `readTurn` ; ce qu'il décide, `buildActions` ; ce qu'il
 * protège, `runMothballs` ; la porte d'âge, `advanceDoor`. Cette fonction ne
 * fait plus que composer les quatre.
 */
export function playGame(options: PlayOptions = {}): PlayResult {
  const o = resolveOptions(options);
  const run = openRun(o);
  playTicks(run, o);
  return snapshot(run, o);
}
