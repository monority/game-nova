import { expect } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks, type TickFlows } from "@/domain/simulation/tick.js";
import type { IndustryAllocationPolicy } from "@/domain/jobs/jobs.js";
import { allRoadCells } from "@/domain/road/road.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  foodProductionPerTick,
  nominalWaterPerWell,
} from "@/domain/production/production.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { housingCapacity } from "@/domain/population/population.js";
import { validateResidenceUpgrade } from "@/domain/building/residence.js";
import { isActive } from "@/domain/building/building.js";
import { FOOD_TRIAGE_TICKS, planFoodReserve } from "@/domain/storage/reserve.js";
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
 */

export const SELFPLAY_CONFIG = {
  seed: "selfplay",
  width: 16,
  height: 16,
  woodDeposits: [{ x: 5, y: 5, amount: 60 }],
  stoneDeposits: [{ x: 10, y: 10, amount: 60 }],
};

export const SELFPLAY_TICK_BUDGET = 1500;

/** Step106: how the scripted player regards the residence ladder. */
export type ResidenceUpgradePolicy = "never" | "prefer" | "planksShort" | "depth";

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
 *    and wakes them as soon as it is not.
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
  getters: "shipped" | "managed";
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
  const wellsWanted = Math.ceil(pop / nominalWaterPerWell(state)) + 1;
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
export function buildOrderFor(state: GameState, order: BuildOrder): BuildGroup[] {
  if (order === "urgency") return urgencyOrder(state);
  if (order === "layered") return layeredOrder(state);
  return BUILD_ORDERS[order];
}

/** The shipped player, to the letter: every guard keeps its baseline. */
export const SHIPPED_TUNING: GovernorTuning = {
  workshops: "shipped",
  getters: "shipped",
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

/** The ladder order that best posture carries (`prefer`, not `depth`). */
export const BEST_MEASURED_RESIDENCE: ResidenceUpgradePolicy = "prefer";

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

/** The ladder order the adaptive player carries (the one Step113 elected). */
export const ADAPTIVE_RESIDENCE: ResidenceUpgradePolicy = "prefer";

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

/** The ladder order the layered player carries (unchanged, `prefer`). */
export const LAYERED_RESIDENCE: ResidenceUpgradePolicy = "prefer";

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
      woodDeposits: [
        { x: 10, y: 5, amount: 60 },
        { x: 4, y: 4, amount: 40 },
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
        { x: 3, y: 3, amount: 60 },
        { x: 12, y: 4, amount: 40 },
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
 * Step106: pay for one slot by raising a house instead of sprawling. Cheapest
 * rung first, so stone is spread over the settlement rather than hoisted into
 * one tower, and only operational houses — an unfinished house has no slots
 * yet, so upgrading it would buy capacity nobody can sleep in. The command
 * validates the rung, the age and the stores: the governor proposes, the game
 * law decides (age 3 gates the tools rung, which is why this is exported: the
 * bench replays it after a directed age transition).
 *
 * Step111: `depth` hoists the HIGHEST house first instead, so one house reaches
 * the last rung before the next one starts climbing. Step110 measured that the
 * breadth-first order never reaches it at all (37-39 slots, every one level 2),
 * so the ladder mark needs this order to find out whether the rung is reachable
 * by playing well or is out of reach whatever the player does. Still the
 * harness's player policy, not a game rule: nothing in `src/` calls it.
 */
export function upgradeCheapestResidence(state: GameState, depth = false): boolean {
  const houses = Object.values(state.buildings)
    .filter((b) => b.type === "residence" && isActive(b))
    .sort((a, b) =>
      depth
        ? b.level - a.level || a.y - b.y || a.x - b.x
        : a.level - b.level || a.y - b.y || a.x - b.x,
    );
  for (const house of houses) {
    if (!validateResidenceUpgrade(state, house.id).ok) continue;
    return applyCommand(state, { kind: "upgradeResidence", id: house.id }).ok;
  }
  return false;
}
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
 * Producer/parks rest at high stocks (no maintenance) and wake at low stocks.
 *
 * Exported since Step106: a bench that plays the governor and then keeps
 * playing (the Age-3 pair) has to keep resting and waking the industry too, or
 * it would measure a colony whose woodcutter is asleep for a reason nobody
 * re-checks.
 */
export function manageMothballs(
  state: GameState,
  tuning: GovernorTuning = SHIPPED_TUNING,
): void {
  const pop = state.population;
  // Water triage (Step065): with no market draining the granary, food sits
  // high, so the food triage below never fires and the workforce ends up in
  // workshops while the cistern empties. Rest industry first — it is the only
  // workplace that earns without keeping anyone alive — then revive it once
  // the cistern is comfortable again.
  // Step085 (measured 2026-11-17): the band below cannot wake industry in the
  // healthy regime, and the posture it leaves behind is DOMINATED. The growing
  // line ends with all 4 workshops dormant from t≈400 with commerce 0, on
  // +4/tick and pollution 37 — not because they are off the road (4/4 are
  // adjacent to a road, 71 road cells) but because the cistern never holds
  // `pop * 2` water once production equals consumption (86 for 86 mouths, the
  // stock living at 0-1). Waking them at t=1500 costs no water (production
  // stays 86, pressure 0, no well loses its worker: staffed 66 → 70) and pays
  // +12/tick, but pollutes to 100 because the parks are asleep on their own
  // band; waking both is stable at +9/tick with pollution 0 (57 → 1894 in 200
  // ticks, planks 38 until the wood runs out). The other bands were swept and
  // are dead but harmless (wells never rest, parks cannot wake while nothing
  // emits, the food triage rest frees an already-idle worker at pop 86). Past
  // t=1500 both postures are linear and unbounded (dormant +4.00/tick,
  // industry+parks +9.02/tick to t=3500): the posture sets the slope of a
  // stock nothing consumes, since growth is the only sink and this line caps
  // it. Left
  // unchanged on purpose:
  // which posture the colony ends in is a design call, measured both ways in
  // docs/STATE.md.
  const reserve = planFoodReserve(state);
  const workshops = Object.values(state.buildings)
    .filter((b) => b.type === "workshop")
    .sort((a, b) => a.y - b.y || a.x - b.x);
  // Step107: the input shortage is what makes a dormant workshop the wrong
  // answer — it is the only building that turns wood into planks and planks
  // into tools, so a colony that rests it for lack of a comfortable cistern
  // can never make the next rung's tools. The shipped band is untouched.
  const shortsInputs =
    state.resources.wood < pop * 2 ||
    state.resources.planks < pop ||
    state.resources.tools < pop;
  if (state.resources.water < pop) {
    for (const b of workshops) {
      if (b.active) applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false });
    }
  } else if (state.resources.water > pop * 2 || (tuning.workshops === "managed" && shortsInputs)) {
    for (const b of workshops) {
      if (!b.active) applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true });
    }
  }
  // Reserve doctrine (Step068): the farm count is whatever holds the target
  // reserve, so there is no separate "rest a farm when food is high" rule any
  // more — at 3%/tick stock and production are coupled, and two thresholds
  // fighting each other would toggle farms every tick.
  const activeFarms = Object.values(state.buildings)
    .filter((f) => f.type === "farm" && f.active)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  if (activeFarms.length > reserve.farms) {
    for (const f of activeFarms.slice(reserve.farms)) {
      applyCommand(state, { kind: "setBuildingActive", id: f.id, active: false });
    }
  } else if (activeFarms.length < reserve.farms) {
    const resting = Object.values(state.buildings)
      .filter((f) => f.type === "farm" && !f.active)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    for (const f of resting.slice(0, reserve.farms - activeFarms.length)) {
      applyCommand(state, { kind: "setBuildingActive", id: f.id, active: true });
    }
  }
  for (const b of Object.values(state.buildings)) {
    // Food triage first: rest wood/stone getters so workers flow
    // deterministically to farms next tick. Workshops keep earning and
    // parks keep absorbing.
    // The floor is ticks of consumption (Step068), not the old `pop + 4`
    // offset, which meant a different autonomy at every population.
    //
    // WELLS ARE OUT (Step084, measured 2026-11-17). This rule was written when
    // its own comment could say "water shortage pauses admission but never
    // kills": because of that, it rested wells too, and the workforce went to
    // the farms. Steps 078-082 changed the price of a dry cistern (pressure,
    // crisis bills, departures), and the rule also disarmed Step081's reserve
    // — an inactive well is not an eligible workplace, so the reserve has
    // nothing to staff. Measured on the growing line (housing 240, growth 86):
    // at t=1500 food 80 sat under a floor of pop 53 x 2 = 106, all 29 wells
    // were rested, water production fell to 0, pressure reached 100 and 53
    // colonists went unserved while the treasury was drained by the bill. A
    // colony short of food still has to drink, so wells follow the water band
    // below, which already rests them above `pop * 4 + 8`.
    if (b.type === "lumberCamp" || b.type === "quarry") {
      const thin = state.resources.food < reserve.triageFloor;
      // Step107: "thin" is not the same as "starving". The shipped rule rests
      // the getters whenever the granary is under two ticks of food and never
      // wakes them, so a colony sitting at its (correct) reserve keeps the
      // whole wood chain asleep forever. A managed player rests them only on a
      // structural gap — the granary thin AND production under consumption —
      // and puts them back to work once production carries the mouths.
      const structuralGap = foodProductionPerTick(state) < state.population;
      const rest = tuning.getters === "shipped" ? thin : thin && structuralGap;
      if (rest) {
        if (b.active) applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false });
        continue;
      }
      if (tuning.getters === "managed" && !b.active) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true });
      }
      continue;
    }
    if (b.type === "well") {
      if (b.active && state.resources.water > pop * 4 + 8) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false });
      } else if (!b.active && state.resources.water < pop * 2 + 3) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true });
      }
    }
    if (b.type === "park") {
      if (b.active && state.pollution < 40) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false });
      } else if (!b.active && state.pollution > 60) {
        applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true });
      }
    }
  }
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

export function checkInvariants(state: GameState): void {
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
}

export function playGame(
  crisisAt = -1,
  stopEarly = true,
  housingCap = 14,
  growthCap?: number,
  events: false | EventFrequency = false,
  onTick?: (state: GameState) => void,
  config: WorldConfig = SELFPLAY_CONFIG,
  // ADR atelier (2026-11-20): a long run needs a longer budget than the gate.
  // Default unchanged, so every existing caller keeps its 1 500-tick horizon.
  tickBudget: number = SELFPLAY_TICK_BUDGET,
  // Dossier workforce-allocation (2026-11-20): the reference policy builds
  // ONE lumber camp and FOUR workshops, and those two caps decide whether the
  // measured wood shortage is a law or a harness choice. Parameterised with
  // the defaults unchanged, exactly like tickBudget above, so every existing
  // caller and the three reference assertions keep their behaviour.
  campCap: number = 1,
  workshopCap: number = 4,
  // W1-C1 (2026-11-20): the experimental allocation policy and the per-tick
  // flow record. Both default to the shipped behaviour — no existing caller
  // moves, and the three reference assertions keep their baseline.
  policy: IndustryAllocationPolicy = "conditional-wood",
  flows?: TickFlows,
  // Step106: does the scripted player know the residence ladder at all? The
  // shipped value stays `never`, so every guard above keeps describing the
  // colony it described before Step104. The two other postures measure what
  // the ladder is worth (docs/roadmap/Step106-governor-residence-ladder.md)
  // instead of taking the claim on faith:
  //  - `prefer`  buys the rung before the parcel whenever slots are short;
  //  - `planksShort` keeps the parcel first and treats the rung as insurance,
  //    buying it only when a house cannot be paid for in planks;
  //  - `depth` (Step111) is `prefer` that hoists the tallest house first, so a
  //    house can reach the top rung instead of the whole quarter reaching 2.
  residencePolicy: ResidenceUpgradePolicy = "never",
  // Step107: the postures the learner may try. Default = the shipped player,
  // so this parameter cannot move a guard that does not ask for it.
  tuning: GovernorTuning = SHIPPED_TUNING,
): PlayResult {
  const state = createInitialState(config);
  if (events) {
    // Step047 guard: the documented governor doctrine must survive the
    // controlled events (frequent cursor = worst recurrence in budget).
    if (!applyCommand(state, { kind: "configureEvents", enabled: true, frequency: events }).ok) {
      throw new Error("events configuration failed");
    }
  }
  const phases: string[] = [];
  const seen = new Set<string>();
  const traj: string[] = [];
  const mark = (name: string): void => {
    if (!seen.has(name)) {
      seen.add(name);
      phases.push(name + "@" + state.tick);
    }
  };

  const tryBuild = (type: BuildingType, road: boolean, reserve: number): boolean => {
    const def = BUILDING_DEFINITIONS[type];
    if (state.resources.money < def.moneyCost + (road ? 5 : 0) + reserve) return false;
    if (state.resources.planks < def.plankCost || state.resources.water < def.waterCost) return false;
    const roads = allRoadCells(state.roads);
    // Step035: scan free cells in canonical order for the first with a
    // buildable road neighbor. First-free-cell-only deadlocks permanently
    // once that cell's neighbors fill — a real player simply picks another
    // spot. Pairing rule: emergency farm builds stay capped (farmHeadroom)
    // so working placement cannot spam farms on exact-balance pinning.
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
  };

  const tryBuildNearDeposit = (
    type: BuildingType,
    deposits: GameState["woodDeposits"],
    road: boolean,
    reserve: number,
  ): boolean => {
    const def = BUILDING_DEFINITIONS[type];
    if (state.resources.money < def.moneyCost + (road ? 5 : 0) + reserve) return false;
    if (state.resources.planks < def.plankCost || state.resources.water < def.waterCost) return false;
    const roads = allRoadCells(state.roads);
    for (const key of Object.keys(deposits).sort()) {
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
  };

  const tryUpgradeResidence = (): boolean =>
    upgradeCheapestResidence(state, residencePolicy === "depth");

  for (let t = 0; t < tickBudget; t++) {
    if (t === crisisAt) {
      state.resources.money = 0;
      state.resources.food = 8;
    }
    const pop = state.population;
    const money = state.resources.money;
    const housing = countType(state, "residence");
    // Step035: phased housing cap — run the proven early path (Age 1 to
    // Age 2), then open growth. Undefined growthCap = legacy behavior.
    const capNow = growthCap !== undefined && seen.has("age2") ? growthCap : housingCap;
    manageMothballs(state, tuning);

    // Step031: storage pressure — a pinned stock means the surplus
    // engine outgrew capacity (farm rest thresholds and project buffers
    // assume headroom). The player answer is a warehouse; the governor
    // builds up to 4 (each +50/50, industry-gated via 2 planks).
    const foodPinned = state.resources.food >= foodCapacity(state) - 1;
    const waterPinned = state.resources.water >= waterCapacity(state) - 1;
    // Step068: the reserve plan also answers the storage question — when the
    // target reserve does not fit the granary, storage is a food decision.
    const reserve = planFoodReserve(state);
    const foodBelowNeed = foodProductionPerTick(state) < pop;
    const structuralFoodGap = state.resources.food < reserve.triageFloor && foodBelowNeed;
    // Emergency farms respect the same staffing-ratio ceiling as normal
    // builds (Step035): above ceil(pop/2)+1 a new farm cannot be staffed
    // (workers are the constraint — Step022 triage doctrine) and only
    // adds upkeep. Without the cap, exact-balance pinning (food stuck
    // at 0 with production == consumption) spams farms forever once
    // placement works, diluting staffing until wells go dry.
    const farmHeadroom =
      countType(state, "farm") < reserve.farms &&
      // staffing ceiling kept from Step035: above one farm per two colonists
      // a new farm cannot be staffed (workers are the constraint) and only
      // adds upkeep.
      countType(state, "farm") < Math.ceil(pop / 2) + 1;
    // Bank phase: at pop>=10 with a living colony, stop expanding and bank
    // 400 for the back-to-back tech run (tre200 must hold at advance).
    const banking = pop >= 10 && state.researchedTechs.length < 3 && money < 400;
    // Step106: a rung before a parcel. Both give exactly one slot; the rung
    // costs stone (and later tools) and no plank, the parcel costs a plank
    // and a cell. Gated on the colony actually being short of slots, so it
    // never spends stone the opening needs. `planksShort` asks the same
    // question from the other side: the ladder only exists for a colony that
    // cannot pay a parcel, which is what makes it insurance rather than a
    // second price list.
    //
    // Step108: the growth list is now five named groups so the ORDER becomes a
    // posture a bench can vary (see `BUILD_ORDERS`). The groups are the same
    // entries, in the same conditions, as the flat list Step106 shipped; only
    // their sequence moves, and `shipped` is that sequence.
    const housingGroup: Array<[boolean, () => boolean]> = [
      [
        !banking &&
          (residencePolicy === "prefer" || residencePolicy === "depth") &&
          pop >= housingCapacity(state),
        tryUpgradeResidence,
      ],
      [
        !banking &&
          residencePolicy === "planksShort" &&
          pop >= housingCapacity(state) &&
          state.resources.planks < BUILDING_DEFINITIONS.residence.plankCost,
        tryUpgradeResidence,
      ],
      [!banking && housing < capNow && pop >= housing && money > 60, () => tryBuild("residence", false, 20)],
    ];
    const farmGroup: Array<[boolean, () => boolean]> = [
      [!banking && countType(state, "farm") < reserve.farms && money > 60, () => tryBuild("farm", true, 20)],
    ];
    const wellGroup: Array<[boolean, () => boolean]> = [
      // D2 (2026-11-19): size on the NOMINAL yield read from the law, never on a
      // written-down 2 — the +1 stays the margin, and a drought is absorbed by the
      // water stock rather than by capacity.
      [!banking && countType(state, "well") < Math.ceil(pop / nominalWaterPerWell(state)) + 1 && money > 60, () => tryBuild("well", true, 20)],
    ];
    const industryGroup: Array<[boolean, () => boolean]> = [
      [!banking && countType(state, "lumberCamp") < campCap && money > 60, () => tryBuildNearDeposit("lumberCamp", state.woodDeposits, true, 20)],
      [!banking && countType(state, "quarry") < 1 && state.resources.planks >= 5 && money > 60, () => tryBuildNearDeposit("quarry", state.stoneDeposits, true, 20)],
    ];
    const parkGroup: Array<[boolean, () => boolean]> = [
      // Step074: up to three parks. One was enough while growth stopped at
      // pop 24 for other reasons; with housing open the measured blocker is
      // air quality itself (quality 21 against the admission gate of 25,
      // pollution 79), so a single park left a big settlement unable to grow.
      [!banking && countType(state, "park") < 3 && (state.pollution > 25 || money > 200) && money > 60, () => tryBuildNearDeposit("park", state.woodDeposits, false, 20)],
    ];
    const group = (name: BuildGroup): Array<[boolean, () => boolean]> => {
      if (name === "housing") return housingGroup;
      if (name === "farm") return farmGroup;
      if (name === "well") return wellGroup;
      if (name === "industry") return industryGroup;
      return parkGroup;
    };

    // Priority list, first SUCCESSFUL action wins the tick: the fixed core
    // (emergency food, the banking path, research, workshops, warehouses),
    // then the growth groups in the posture's order.
    const options: Array<[boolean, () => boolean]> = [
      [banking && structuralFoodGap && farmHeadroom, () => tryBuild("farm", true, 0)],
      [banking && countType(state, "workshop") < 2 && money > 50, () => tryBuild("workshop", true, 0)],
      [!banking && structuralFoodGap && farmHeadroom, () => tryBuild("farm", true, 0)],
      [
        !banking,
        () => {
          for (const tech of TECH_ORDER) {
            const def = TECH_DEFINITIONS[tech];
            if (!def || state.researchedTechs.includes(tech)) continue;
            // Age still gates a technology, and the player keeps a building
            // budget: research comes after the warehouses and farms it can
            // still afford (measured: a 40-unit buffer spent the granary's
            // warehouse and left the endgame granary 7 units under target).
            if (def.age > state.age || state.resources.money < def.cost + 200) continue;
            if (applyCommand(state, { kind: "researchTech", techId: tech }).ok) return true;
          }
          return false;
        },
      ],
      [!banking && countType(state, "workshop") < workshopCap && money > 50, () => tryBuild("workshop", true, 0)],
      [
        !banking &&
          (foodPinned || waterPinned || (reserve.capacityShort && reserve.autonomy < reserve.targetTicks * 0.8)) &&
          countType(state, "warehouse") < 4 &&
          money > 60,
        () => tryBuild("warehouse", false, 20),
      ],
      // Step114: `urgency` re-reads the colony every tick (see `buildOrderFor`).
      ...buildOrderFor(state, tuning.ordering).flatMap(group),
    ];
    for (const [cond, fn] of options) {
      if (cond && fn()) break;
    }

    stepTicks(state, 1, flows, policy);
    checkInvariants(state);
    onTick?.(state);
    if (state.tick % 150 === 0 || state.tick <= 6) {
      traj.push(
        `t${state.tick} pop${state.population} money${Math.floor(state.resources.money)} ` +
        `food${Math.floor(state.resources.food)} water${Math.floor(state.resources.water)} ` +
        `wood${Math.floor(state.resources.wood)} planks${Math.floor(state.resources.planks)} ` +
        `shops${countType(state, "workshop")} techs${state.researchedTechs.length} age${state.age} bldgs${Object.keys(state.buildings).length}`,
      );
    }

    if (state.population >= 12) mark("pop12");
    // Step107: the opportunist stops at Age 3. `advanceAge` itself has no
    // ceiling, and Age 3's milestones stay satisfied, so an unguarded loop
    // walked the colony into an Age 4 the catalog does not describe — a
    // harness question (where does the AI stop?), not a game rule to change.
    const mayAdvance =
      tuning.advance === "opportunist" ? state.age < 3 : state.age === 1;
    if (canAdvanceAge(state) && mayAdvance) {
      mark("ready");
      mustOk(applyCommand(state, { kind: "advanceAge" }));
      mark("age2");
      if (state.age >= 3) mark("age3");
      expectLosslessIncludingTransient(state);
    }
    // Stop once the whole MVP loop is proven: Age 2 AND growth past the
    // opening's housing cap (pop 12). Stopping at age2 alone would cut the
    // run before the pop12 gate is observable (Step065).
    if (stopEarly && seen.has("pop12")) {
      expectLosslessIncludingTransient(state);
      mark("save-mid");
      break;
    }
  }
  return { state, phases, traj };
}
