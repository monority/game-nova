import { describe, expect, it } from "vitest";
import {
  BENCH_MAPS,
  ELECTED_DEPOSIT_POLICY,
  ELECTED_PARK_PLACEMENT,
  playGame,
  SHIPPED_TUNING,
  TOOL_RESERVE_LEAD_TICKS,
  type GovernorTuning,
  type ResidenceUpgradePolicy,
  type DepositPolicy,
  type ParkPriority,
  type ParkPlacement,
  type BuildEvent,
  type ToolPolicy,
  type WoodWakeCap,
} from "./selfplay.governor.js";
import {
  formatScore,
  scoreGame,
  worstObjectives,
  type GameScore,
  type GoalOverrides,
} from "./selfplay.objectives.js";
import type { GameState } from "@/domain/simulation/state.js";
import { emptyTickFlows, type TickFlows } from "@/domain/simulation/tick.js";
import { staffingOrder } from "@/domain/jobs/jobs.js";
import { plankThroughput } from "@/domain/production/transformation.js";
import {
  waterProductionPerTick,
} from "@/domain/production/production.js";
import { waterServed } from "@/domain/water/water.js";
import {
  WEAR_INTERVAL_TICKS,
  ticksUntilToolBill,
  toolReserveTarget,
  wearActive,
} from "@/domain/building/tools.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import {
  emptyWoodChain,
  sampleWoodChain,
  summarizeWoodChain,
  type WoodChain,
} from "./selfplay.woodchain.js";

/**
 * Step107 — the learner bench. Opt-in (`LEARN_GOVERNOR=1`), like the other
 * measuring benches: it is a report, not a gate.
 *
 * What it does, in one sentence: it hands the governor a handful of postures
 * it has never been allowed to try, plays the same seed with each, marks every
 * run with the objectives of `selfplay.objectives.ts`, and prints the
 * leaderboard — so "how should the AI play" becomes a measurement instead of
 * an argument between two comments.
 *
 * The posture space is small and finite on purpose (2 × 2 × 2 × 3 = 24, plus
 * the shipped player as a baseline): three decisions the shipped governor takes
 * once and can never revisit, and the order of the five growth groups
 * (Step108). Enumerating all of them is a complete search, so there is no
 * hill-climbing to tune and no randomness to seed. Bigger spaces (prices,
 * priorities inside a group) are a different step, and they need the owner's
 * call, not a search.
 *
 * Step107, second pass — the first leaderboard ranked nine postures on ONE
 * map, which is how a bench learns the map instead of the game. Three things
 * changed:
 *
 *  - the ranking is the MEAN over three maps of the same size but different
 *    seeds and deposit distances, and the table prints the worst map too: a
 *    posture that only wins at wood 2 cells from the start is a posture that
 *    wins on this map, and the spread says so instead of hiding it;
 *  - every run is marked twice (mid-run and at the horizon), because the
 *    failure this bench exists to catch — an industry asleep for 1 500 ticks —
 *    is a LATE collapse that a final-state mark can miss if something else
 *    happened to pay;
 *  - the table names the objective that costs each posture the most, so a
 *    losing row says why.
 *
 * Two notes the reader should keep:
 *  - the runs are 2 400 ticks and advance the age whenever the gate opens
 *    (`advance: "opportunist"`), because an AI that stops at Age 2 cannot be
 *    asked what it thinks of the Age-3 ladder;
 *  - the residence policy is part of the trial too (`never`, `prefer`,
 *    `depth`), so the bench can see whether a rung is worth the stone — the
 *    Step106 question, now asked by the score rather than by hand — and
 *    whether hoisting one house at a time (Step111) is worth more than
 *    spreading the stone.
 *
 * Step113 — the bench now plays the game the player gets. Until this step the
 * maps carried the self-play seed's 60 stone and 60 wood, i.e. a third of the
 * shipped stone (Step112: 3 × 240) and three fifths of its wood, so every
 * ranking was measured on a map where the ladder is a wall and the forest has
 * no room to regrow. The three maps now carry the shipped budget (720 stone,
 * 100 wood over two deposits), and `depth` joins the trial: Step111 measured
 * that the breadth-first order never reaches the last rung, so a learner that
 * cannot try the order that does was ranking a ladder it could not climb.
 */

const ENABLED = import.meta.env.LEARN_GOVERNOR === "1";
const TICKS = 2400;
const MID_TICKS = 1200;

/**
 * Step109: a what-if target set, not a proposal and not a default. The same
 * games are re-marked with it, so the question "if the bar were higher, would
 * the same posture still win?" gets an answer before the owner touches a
 * declared target. Industry stays 6 (one camp, one quarry and four workshops is
 * the ceiling the workshop cap allows) and money stays absent.
 *
 * Step110 moved the population target to the ladder, so `people` is gone from
 * here and `ladder` takes its place: 27 is nine houses at the top rung.
 */
const STRICTER: GoalOverrides = {
  feed: 8,
  drink: 3,
  ladder: 27,
  home: 36,
  techs: 8,
  tools: 12,
};

interface Candidate {
  tuning: GovernorTuning;
  residence: ResidenceUpgradePolicy;
}

function candidateLabel(c: Candidate): string {
  return (
    `ws:${c.tuning.workshops} get:${c.tuning.getters}` +
    ` houses:${c.residence} order:${c.tuning.ordering}`
  );
}

/** Complete space of the postures the governor may try (age advance fixed). */
const CANDIDATES: Candidate[] = [];
for (const workshops of ["shipped", "managed"] as const) {
  for (const getters of ["shipped", "managed"] as const) {
    for (const residence of ["never", "prefer", "depth"] as const) {
      for (const ordering of ["shipped", "foodFirst", "industryFirst"] as const) {
        CANDIDATES.push({
          tuning: { workshops, getters, advance: "opportunist", ordering },
          residence,
        });
      }
    }
  }
}

/**
 * Step114 — the intelligent order, measured against the written ones.
 *
 * `urgency` is not a sequence a bench can enumerate: it asks the colony every
 * tick what it is short of (see `urgencyOrder`). So it is not a 37th written
 * order, it is a different kind of player, and the fair comparison is the same
 * three switches and the same three residence policies with the order left to
 * the player: 2 × 2 × 3 = 12 runs.
 *
 * Step115 adds a second computed order, `layered` (the reference hierarchy of
 * The Crust and Kingdoms Reborn: what kills first, then the means, then
 * shelter, then comfort), so the same 12 postures are played twice on the same
 * boards — 24 — and the two readings can be ranked against each other rather
 * than against a hunch. Listed separately so the fixed space stays a complete
 * 36 and this trial says exactly what it adds.
 */
const ADAPTIVE_CANDIDATES: Candidate[] = [];
for (const workshops of ["shipped", "managed"] as const) {
  for (const getters of ["shipped", "managed"] as const) {
    for (const residence of ["never", "prefer", "depth"] as const) {
      for (const ordering of ["urgency", "layered"] as const) {
        ADAPTIVE_CANDIDATES.push({
          tuning: { workshops, getters, advance: "opportunist", ordering },
          residence,
        });
      }
    }
  }
}

/**
 * Three maps, same 16×16 size and the shipped budget, different seeds and
 * distances: the shipped layout, a mirror, and a far-corner variant. The
 * governor's placement scans for a free road-adjacent cell, so it needs no
 * map-specific knowledge — which is exactly the claim being tested.
 *
 * Step113: the budget is the shipped one — 3 × 240 stone (Step112) and 100 wood
 * over two deposits (60 + 40, `src/app/boot.ts`) — because a learner ranked on
 * 60 stone and 60 wood was learning a map the player never plays.
 */
// Step114: the maps now live in `selfplay.governor.ts` (`BENCH_MAPS`) so the
// Step114 guard plays exactly these three boards. They were introduced here in
// Step113 and moved, unchanged, when a guard needed them.
const MAPS = BENCH_MAPS;

/**
 * Step118 — one variable: the harness's written `campCap`.
 *
 * The plan's pas B asks whether `campCap = 1` is what starves the chain, and
 * this bench is the only place that number is written (the `playGame` call
 * below passed `1, 4`). It is now read from the environment, defaults to that
 * same `1` — so every existing run and every ranked table is unchanged — and
 * refuses anything outside the three values the plan asks to compare.
 *
 * Même protocole, même carte, même graine, mêmes 61 postures : seule la
 * valeur change, et le rapport publie l'écart.
 */
const CAMP_CAP: number = (() => {
  const raw = import.meta.env.LEARN_CAMP_CAP;
  if (raw === undefined || raw === "") return 1;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 3) {
    throw new Error(`LEARN_CAMP_CAP must be 1, 2 or 3 (got "${raw}")`);
  }
  return value;
})();

/**
 * `LEARN_RUNS=1` prints one JSON line per (posture, carte) with the raw
 * counters Step118 publishes. Tout est lu sur la simulation : stocks et
 * bâtiments sur l'état d'après tick, quantités sur `TickFlows`, et les deux
 * lectures bois/eau sur les fonctions du jeu (`plankThroughput`,
 * `waterServed`) plutôt que sur une formule réécrite ici.
 */
/**
 * Step120 — one variable: does the governed player read the coming tool bill?
 *
 * `shipped` (the default) is the player every earlier ranking measured, so no
 * existing table moves. The three other values are the candidate and its two
 * ablation variants. The comparison is two passes of the SAME 183 games with
 * the same maps, seeds, budget, postures, `campCap` and `SHIPPED_TUNING`; only
 * this argument differs, exactly like `CAMP_CAP` in Step118.
 */
const TOOL_POLICY: ToolPolicy = (() => {
  const raw = import.meta.env.LEARN_TOOL_POLICY;
  if (raw === undefined || raw === "") return "shipped";
  if (raw === "shipped") return raw;
  if (raw === "guard" || raw === "guardAndRung" || raw === "rungOnly") return raw;
  throw new Error(
    `LEARN_TOOL_POLICY must be shipped, guard, guardAndRung or rungOnly (got "${raw}")`,
  );
})();

const EMIT_RUNS = import.meta.env.LEARN_RUNS === "1";

/**
 * Step122 — one variable: how many ticks ahead the `guard` refuses to let a
 * workshop fall asleep for a coming tool bill.
 *
 * Absent = `TOOL_RESERVE_LEAD_TICKS` (3), the Step120 value, so every earlier
 * pass and every guard is unchanged. Only the four windows the step asks to
 * compare are accepted, and anything else fails loudly instead of being
 * silently rounded to a number nobody published.
 */
const TOOL_RESERVE_LEAD: number = (() => {
  const raw = import.meta.env.LEARN_TOOL_RESERVE_LEAD;
  if (raw === undefined || raw === "") return TOOL_RESERVE_LEAD_TICKS;
  const value = Number(raw);
  if (![2, 3, 4, 6].includes(value)) {
    throw new Error(
      `LEARN_TOOL_RESERVE_LEAD must be 2, 3, 4 or 6 (got "${raw}")`,
    );
  }
  return value;
})();

/**
 * Step123 — la borne bois réellement testée. Trois valeurs, toutes nommées :
 * `stock` est le défaut (comportement Step120–122, inchangé), `projected` la
 * même division sur le budget de la loi d'affectation, `gap` l'ablation sans
 * borne. Tout autre texte lève, pour qu'une coquille ne devienne pas une
 * troisième configuration silencieuse.
 */
const WOOD_WAKE_CAP: WoodWakeCap = (() => {
  const raw = import.meta.env.LEARN_WOOD_WAKE_CAP;
  if (raw === undefined || raw === "") return "stock";
  if (raw !== "stock" && raw !== "projected" && raw !== "gap") {
    throw new Error(
      `LEARN_WOOD_WAKE_CAP must be stock, projected or gap (got "${raw}")`,
    );
  }
  return raw;
})();

/**
 * Step125 — une seule variable : vers quel gisement le joueur scripté envoie
 * ses camps. `first` est le placement des Steps032–124 (défaut, aucune table
 * existante ne bouge) ; `spread` visite d'abord un gisement qu'aucun camp ne
 * dessert ; `regrowth-aware` (Step126) partage d'abord un gisement déjà
 * desservi qu'un parc actif régénère. Tout autre texte lève.
 */
const DEPOSIT_POLICY: DepositPolicy = (() => {
  const raw = import.meta.env.LEARN_DEPOSIT_POLICY;
  if (raw === undefined || raw === "") return ELECTED_DEPOSIT_POLICY;
  if (raw === "first" || raw === "spread" || raw === "regrowth-aware") return raw;
  throw new Error(
    `LEARN_DEPOSIT_POLICY must be first, spread or regrowth-aware (got "${raw}")`,
  );
})();

/**
 * Step127 — une seule variable : l'ordre entre le parc et le second camp.
 * `shipped` est l'ordre de tous les Steps032–126 (défaut, aucune table
 * existante ne bouge) ; `park-before-camp` hisse l'essai de parc devant le
 * groupe `industry` quand le second camp est le prochain chantier. Tout autre
 * texte lève.
 */
const PARK_PRIORITY: ParkPriority = (() => {
  const raw = import.meta.env.LEARN_PARK_PRIORITY;
  if (raw === undefined || raw === "") return "shipped";
  if (raw === "shipped" || raw === "park-before-camp") return raw;
  throw new Error(
    `LEARN_PARK_PRIORITY must be shipped or park-before-camp (got "${raw}")`,
  );
})();

/**
 * Step128 — où le parc se pose, indépendamment de l'ordre parc/camp.
 * `first` est le placement de tous les Steps032–127 ; `distinct` (élu par
 * Step128) visite d'abord un gisement desservi par un camp qu'aucun parc ne
 * borde. Le défaut est la politique élue, comme pour `DEPOSIT_POLICY` ; tout
 * autre texte lève.
 */
const PARK_PLACEMENT: ParkPlacement = (() => {
  const raw = import.meta.env.LEARN_PARK_PLACEMENT;
  if (raw === undefined || raw === "") return ELECTED_PARK_PLACEMENT;
  if (raw === "first" || raw === "distinct") return raw;
  throw new Error(`LEARN_PARK_PLACEMENT must be first or distinct (got "${raw}")`);
})();

interface RunCounters {
  /** Step124 — la chaîne du bois, échantillonnée à chaque tick. */
  wood: WoodChain;
  ticks: number;
  popSum: number;
  peakPop: number;
  assignedSum: number;
  vitalSum: number;
  tailSum: number;
  campStaffedSum: number;
  campTicks: number;
  campUnstaffedTicks: number;
  firstCampTick: number | null;
  shopStaffedSum: number;
  idleStaffedShopTicks: number;
  woodStarvedShopTicks: number;
  firstWoodStarvedTick: number | null;
  woodProducedSum: number;
  woodConsumedSum: number;
  planksProducedSum: number;
  planksSpentSum: number;
  prevPlanks: number;
  firstPlanksTick: number | null;
  moneySum: number;
  deficitTicks: number;
  prevMoney: number;
  thirstTicks: number;
  partialWaterTicks: number;
  age2Tick: number | null;
  age3Tick: number | null;
  // Step120 — the tool bill, read where the game charges and where the player
  // decides: the state at `tick % 20 === 19` (what the governor sees before the
  // bill) and the state at `tick % 20 === 0` (the bill's own verdict).
  billTicks: number;
  billSizeSum: number;
  unpaidSum: number;
  unpaidBillTicks: number;
  vitalRestSum: number;
  toolsBeforeBillSum: number;
  toolsBeforeBillTicks: number;
  shortBeforeBillTicks: number;
  waterShortBillTicks: number;
  restTicks: number;
  toolsProducedSum: number;
  foodProducedSum: number;
  // Step121 — the guard, as exercised (read off `PlayResult.guard`) and the
  // colony's own thin-granary ticks, so "pénurie critique" has a definition.
  guardUrgentTicks: number;
  guardWoken: number;
  foodShortTicks: number;
}

function emptyCounters(): RunCounters {
  return {
    wood: emptyWoodChain(),
    ticks: 0,
    popSum: 0,
    peakPop: 0,
    assignedSum: 0,
    vitalSum: 0,
    tailSum: 0,
    campStaffedSum: 0,
    campTicks: 0,
    campUnstaffedTicks: 0,
    firstCampTick: null,
    shopStaffedSum: 0,
    idleStaffedShopTicks: 0,
    woodStarvedShopTicks: 0,
    firstWoodStarvedTick: null,
    woodProducedSum: 0,
    woodConsumedSum: 0,
    planksProducedSum: 0,
    planksSpentSum: 0,
    prevPlanks: -1,
    firstPlanksTick: null,
    moneySum: 0,
    deficitTicks: 0,
    prevMoney: -1,
    thirstTicks: 0,
    partialWaterTicks: 0,
    age2Tick: null,
    age3Tick: null,
    billTicks: 0,
    billSizeSum: 0,
    unpaidSum: 0,
    unpaidBillTicks: 0,
    vitalRestSum: 0,
    toolsBeforeBillSum: 0,
    toolsBeforeBillTicks: 0,
    shortBeforeBillTicks: 0,
    waterShortBillTicks: 0,
    restTicks: 0,
    toolsProducedSum: 0,
    foodProducedSum: 0,
    guardUrgentTicks: 0,
    guardWoken: 0,
    foodShortTicks: 0,
  };
}

function countTick(t: RunCounters, s: GameState, flows: TickFlows): void {
  const eligible = staffingOrder(s);
  const capacity = (b: (typeof eligible)[number]): number =>
    BUILDING_DEFINITIONS[b.type].jobCapacity;
  const staffed = eligible.filter((b) => b.staffed);
  const camps = eligible.filter((b) => b.type === "lumberCamp");
  const campsStaffed = camps.filter((b) => b.staffed).length;
  const shops = eligible.filter((b) => b.type === "workshop");
  const shopsStaffed = shops.filter((b) => b.staffed).length;

  // Step124 : lecture de la chaîne avant les compteurs historiques, sur le
  // même état et les mêmes flux — aucun compteur existant ne change.
  sampleWoodChain(t.wood, s, flows);

  t.ticks += 1;
  t.popSum += s.population;
  t.peakPop = Math.max(t.peakPop, s.population);
  t.assignedSum += staffed.reduce((n, b) => n + capacity(b), 0);
  t.vitalSum += staffed
    .filter((b) => b.type === "farm" || b.type === "well")
    .reduce((n, b) => n + capacity(b), 0);
  t.tailSum += staffed
    .filter((b) => b.type !== "farm" && b.type !== "well")
    .reduce((n, b) => n + capacity(b), 0);
  t.campStaffedSum += campsStaffed;
  t.shopStaffedSum += shopsStaffed;
  if (camps.length > 0) {
    t.campTicks += 1;
    if (t.firstCampTick === null) t.firstCampTick = s.tick;
    if (campsStaffed === 0) t.campUnstaffedTicks += 1;
  }
  if (shops.length > 0 && flows.planksProduced === 0 && shopsStaffed > 0) {
    t.idleStaffedShopTicks += 1;
  }
  // La lecture du jeu lui-même : combien d'ateliers staffés ont vraiment de
  // quoi transformer. L'écart est la faim de bois, pas une formule inventée.
  const starving = Math.max(0, shopsStaffed - plankThroughput(s));
  t.woodStarvedShopTicks += starving;
  if (starving > 0 && t.firstWoodStarvedTick === null) t.firstWoodStarvedTick = s.tick;
  t.woodProducedSum += flows.woodProduced;
  t.woodConsumedSum += flows.woodConsumed;
  t.planksProducedSum += flows.planksProduced;
  if (flows.planksProduced > 0 && t.firstPlanksTick === null) t.firstPlanksTick = s.tick;
  if (t.prevPlanks >= 0) {
    const delta = s.resources.planks - t.prevPlanks;
    if (delta < 0) t.planksSpentSum += -delta;
  }
  t.prevPlanks = s.resources.planks;
  t.moneySum += s.resources.money;
  if (t.prevMoney >= 0 && s.resources.money < t.prevMoney) t.deficitTicks += 1;
  t.prevMoney = s.resources.money;
  if (s.resources.water < 1) t.thirstTicks += 1;
  // Couverture du tick suivant, la lecture du panneau (stats.ts) : le stock
  // d'après tick plus la production des puits, contre le besoin.
  const served = waterServed(s.resources.water, waterProductionPerTick(s), s.population);
  if (served < s.population) t.partialWaterTicks += 1;
  if (s.age >= 2 && t.age2Tick === null) t.age2Tick = s.tick;
  if (s.age >= 3 && t.age3Tick === null) t.age3Tick = s.tick;

  // Step120 — the bill. Every reading is taken from the state the tick left
  // behind, never re-derived: `toolReserveTarget` is the bill's own size,
  // `restingWorkplaces` is the set the charge actually left out, and the water
  // coverage is the panel's `waterServed` at the same instant.
  t.toolsProducedSum += flows.toolsProduced;
  t.foodProducedSum += flows.foodProduced;
  // One tick of food for every mouth: a state reading, not a game formula.
  if (s.resources.food < s.population) t.foodShortTicks += 1;
  t.restTicks += Object.keys(s.restingWorkplaces).length;
  if (wearActive(s)) {
    // `ticksUntilToolBill` reads 1 on the last tick before the charge.
    if (ticksUntilToolBill(s) === 1) {
      const bill = toolReserveTarget(s);
      t.toolsBeforeBillSum += s.resources.tools;
      t.toolsBeforeBillTicks += 1;
      t.billSizeSum += bill;
      if (s.resources.tools < bill) t.shortBeforeBillTicks += 1;
    }
    if (s.tick % WEAR_INTERVAL_TICKS === 0) {
      t.billTicks += 1;
      const unpaid = Object.keys(s.restingWorkplaces).length;
      t.unpaidSum += unpaid;
      if (unpaid > 0) t.unpaidBillTicks += 1;
      t.vitalRestSum += Object.values(s.buildings).filter(
        (b) =>
          s.restingWorkplaces[b.id] === true && (b.type === "farm" || b.type === "well"),
      ).length;
      const served = waterServed(s.resources.water, waterProductionPerTick(s), s.population);
      if (served < s.population) t.waterShortBillTicks += 1;
    }
  }
}

function finishRun(
  posture: string,
  mapName: string,
  t: RunCounters,
  state: GameState,
  guard: { urgentTicks: number; woken: number; capBindingTicks: number; prevented: number; minWoodCapShops: number | null; maxGapShops: number },
  leadTicks: number,
  woodWakeCap: WoodWakeCap,
  depositPolicy: DepositPolicy,
  parkPriority: ParkPriority,
  parkPlacement: ParkPlacement,
  builds: BuildEvent[],
  endState: GameState,
): Record<string, unknown> {
  const score = scoreGame(state);
  const strict = scoreGame(state, STRICTER);
  const value = (id: string): number => score.rows.find((r) => r.id === id)?.value ?? 0;
  const buildings = Object.values(state.buildings);
  const ofType = (type: string) => buildings.filter((b) => b.type === type);
  const camps = ofType("lumberCamp");
  const shops = ofType("workshop");
  // Step128 — la couverture des gisements, lue sur l'état de FIN (2 400 ticks)
  // et non sur la trace : tout bâtiment du jour 0 y figure, et une cellule ne
  // compte qu'une fois. Couvert ≠ régénéré : la couverture accepte un parc au
  // repos, la repousse exige un parc actif (`depositRegrows`).
  const endWoodKeys = Object.keys(endState.woodDeposits).sort();
  const endBuildings = Object.values(endState.buildings);
  const endParks = endBuildings.filter((b) => b.type === "park");
  const endCamps = endBuildings.filter((b) => b.type === "lumberCamp");
  const orth = (b: { x: number; y: number }, key: string): boolean => {
    const [dx = 0, dy = 0] = key.split(",").map(Number);
    return Math.abs(b.x - dx) + Math.abs(b.y - dy) === 1;
  };
  const parksOn = (key: string): number => endParks.filter((b) => orth(b, key)).length;
  const coveredKeys = endWoodKeys.filter((key) => parksOn(key) > 0);
  const servedNoPark = endWoodKeys.filter(
    (key) => endCamps.some((b) => orth(b, key)) && parksOn(key) === 0,
  );
  const sharingParkIds = new Set(
    endParks
      .filter((park) => endWoodKeys.some((key) => orth(park, key) && parksOn(key) > 1))
      .map((park) => park.id),
  );
  const map = MAPS.find((m) => m.name === mapName);
  const woodInitial = (map?.config.woodDeposits ?? []).reduce((n, d) => n + (d.amount ?? 0), 0);
  return {
    campCap: CAMP_CAP,
    toolPolicy: TOOL_POLICY,
    // Step122 : la fenêtre RÉELLEMENT utilisée, relue sur `PlayResult` et pas
    // sur la variable d'environnement (configuré n'est pas exercé).
    toolReserveLeadTicks: leadTicks,
    // Step123 : la borne bois RÉELLEMENT lue, relue sur `PlayResult`.
    woodWakeCap,
    // Step125 : la politique de placement RÉELLEMENT lue, relue sur `PlayResult`.
    depositPolicy,
    // Step127 : l'ordre parc/camp RÉELLEMENT lu, relu sur `PlayResult`, et la
    // trace des constructions telle que la partie l'a produite.
    parkPriority,
    // Step128 : le placement RÉELLEMENT lu, relu sur `PlayResult`, et la
    // couverture des gisements à la fin de la partie.
    parkPlacement,
    parksFinal: endParks.length,
    depositsWood: endWoodKeys.length,
    depositsCoveredByPark: coveredKeys.length,
    depositsServedNoPark: servedNoPark.length,
    parksSharingPile: sharingParkIds.size,
    builds,
    map: mapName,
    posture,
    score: score.total,
    strictScore: strict.total,
    age: score.age,
    population: score.population,
    peakPop: t.peakPop,
    meanPop: t.popSum / Math.max(1, t.ticks),
    ladder: value("ladder"),
    home: value("home"),
    tools: value("tools"),
    industry: value("industry"),
    woodInitial,
    woodExtracted: t.woodProducedSum,
    woodRemaining: Object.values(state.woodDeposits).reduce((n, d) => n + d.remaining, 0),
    woodStock: state.resources.wood,
    woodConsumed: t.woodConsumedSum,
    camps: camps.length,
    campsActive: camps.filter((b) => b.active).length,
    campsStaffed: camps.filter((b) => b.staffed).length,
    campStaffedTicks: t.campStaffedSum,
    campTicks: t.campTicks,
    campUnstaffedTicks: t.campUnstaffedTicks,
    firstCampTick: t.firstCampTick,
    woodStarvedShopTicks: t.woodStarvedShopTicks,
    firstWoodStarvedTick: t.firstWoodStarvedTick,
    planksProduced: t.planksProducedSum,
    planksSpent: t.planksSpentSum,
    planksStock: state.resources.planks,
    workshops: shops.length,
    workshopsStaffed: shops.filter((b) => b.staffed).length,
    shopStaffedTicks: t.shopStaffedSum,
    idleStaffedShopTicks: t.idleStaffedShopTicks,
    firstPlanksTick: t.firstPlanksTick,
    planksPerTick: t.planksProducedSum / Math.max(1, t.ticks),
    assignedMean: t.assignedSum / Math.max(1, t.ticks),
    vitalMean: t.vitalSum / Math.max(1, t.ticks),
    tailMean: t.tailSum / Math.max(1, t.ticks),
    unassignedMean:
      (t.popSum - t.assignedSum) / Math.max(1, t.ticks),
    moneyFinal: state.resources.money,
    moneyMean: t.moneySum / Math.max(1, t.ticks),
    deficitTicks: t.deficitTicks,
    waterStock: state.resources.water,
    thirstTicks: t.thirstTicks,
    partialWaterTicks: t.partialWaterTicks,
    waterPressure: state.waterPressure,
    age2Tick: t.age2Tick,
    age3Tick: t.age3Tick,
    billTicks: t.billTicks,
    billSizeMean: t.billTicks > 0 ? t.billSizeSum / t.billTicks : 0,
    unpaidMean: t.billTicks > 0 ? t.unpaidSum / t.billTicks : 0,
    unpaidBillTicks: t.unpaidBillTicks,
    vitalRestMean: t.billTicks > 0 ? t.vitalRestSum / t.billTicks : 0,
    toolsBeforeBillMean:
      t.toolsBeforeBillTicks > 0 ? t.toolsBeforeBillSum / t.toolsBeforeBillTicks : 0,
    shortBeforeBillShare:
      t.toolsBeforeBillTicks > 0 ? t.shortBeforeBillTicks / t.toolsBeforeBillTicks : 0,
    waterShortBillTicks: t.waterShortBillTicks,
    restMean: t.restTicks / Math.max(1, t.ticks),
    toolsProduced: t.toolsProducedSum,
    foodProduced: t.foodProducedSum,
    foodShortTicks: t.foodShortTicks,
    guardUrgentTicks: guard.urgentTicks,
    guardWoken: guard.woken,
    // Step123 — le plafond bois, mesuré là où il décide.
    guardCapBindingTicks: guard.capBindingTicks,
    guardPreventedWakes: guard.prevented,
    guardMinWoodCapShops: guard.minWoodCapShops,
    guardMaxGapShops: guard.maxGapShops,
    // Step124 — le diagnostic de la chaîne, une ligne par partie.
    woodChain: summarizeWoodChain(t.wood),
  };
}

interface Run {
  mid: GameScore;
  final: GameScore;
  /** Step109: kept so the same game can be re-marked against other targets. */
  state: GameState;
}

interface Row {
  label: string;
  runs: Map<string, Run>;
  mean: number;
  worst: number;
  worstMap: string;
}

describe.skipIf(!ENABLED)("learn the governor (Step107, opt-in)", () => {
  it(
    "ranks the postures the shipped player never tries, on three maps",
    () => {
      // The report asserts inside loops over maps and candidates, so pin their
      // size: a dataset that quietly shrank would make those loops vacuous.
      expect(MAPS).toHaveLength(3);
      expect(CANDIDATES).toHaveLength(36);
      expect(ADAPTIVE_CANDIDATES).toHaveLength(24);
      // Step120: which player is being measured, so a pasted table cannot be
      // mistaken for the other pass.
      console.log(
        `Step124 — chaîne du bois · tool policy: ${TOOL_POLICY}, campCap: ${CAMP_CAP}, ` +
          `tool reserve window: ${TOOL_RESERVE_LEAD} ticks, ` +
          `wood wake cap: ${WOOD_WAKE_CAP}, deposit policy: ${DEPOSIT_POLICY}, ` +
          `park priority: ${PARK_PRIORITY}, park placement: ${PARK_PLACEMENT}`,
      );

      const rows: Row[] = [];
      const play = (
        label: string,
        tuning: GovernorTuning,
        residence: ResidenceUpgradePolicy,
      ): Map<string, Run> => {
        const runs = new Map<string, Run>();
        for (const map of MAPS) {
          let mid: GameScore | undefined;
          const counters = emptyCounters();
          // Les flux ne sont demandés que pour la trace : sans `LEARN_RUNS`,
          // le chemin mesuré reste celui d'avant, sans calcul supplémentaire.
          const flows = EMIT_RUNS ? emptyTickFlows() : undefined;
          const builds: BuildEvent[] = [];
          const played = playGame({
            stopEarly: false,
            housingCap: 24,
            growthCap: 24,
            onTick: (s) => {
              // Step116: both marks are read one tick before a bill
              // (`MID_TICKS - 1`, then `markState`), never on the tick the
              // tool bill has just been charged. See `PlayResult.markState`.
              if (s.tick >= MID_TICKS - 1 && mid === undefined) mid = scoreGame(s);
              // Step118 : la trace brute, seulement quand on la demande.
              if (flows) countTick(counters, s, flows);
            },
            config: map.config,
            tickBudget: TICKS,
            campCap: CAMP_CAP,
            flows,
            residencePolicy: residence,
            tuning,
            toolPolicy: TOOL_POLICY,
            toolReserveLeadTicks: TOOL_RESERVE_LEAD,
            woodWakeCap: WOOD_WAKE_CAP,
            depositPolicy: DEPOSIT_POLICY,
            parkPriority: PARK_PRIORITY,
            parkPlacement: PARK_PLACEMENT,
            buildTrace: EMIT_RUNS ? builds : undefined,
          });
          const { markState, state: endState } = played;
          runs.set(map.name, {
            mid: mid ?? scoreGame(markState),
            final: scoreGame(markState),
            state: markState,
          });
          if (EMIT_RUNS) {
            const run = finishRun(
              label,
              map.name,
              counters,
              markState,
              played.guard,
              played.toolReserveLeadTicks,
              played.woodWakeCap,
              played.depositPolicy,
              played.parkPriority,
              played.parkPlacement,
              builds,
              endState,
            );
            console.log(`[run] ${JSON.stringify(run)}`);
          }
        }
        return runs;
      };

      /** The mean and worst map of a set of runs, under any target set. */
      const summarize = (
        label: string,
        runs: Map<string, Run>,
        goals: GoalOverrides = {},
      ): Row => {
        const totals = [...runs.entries()].map(([name, run]) => ({
          name,
          total: scoreGame(run.state, goals).total,
        }));
        const mean = totals.reduce((sum, cell) => sum + cell.total, 0) / totals.length;
        let worst = totals[0]?.total ?? 0;
        let worstMap = totals[0]?.name ?? "base";
        for (const cell of totals) {
          if (cell.total <= worst) {
            worst = cell.total;
            worstMap = cell.name;
          }
        }
        return { label, runs, mean, worst, worstMap };
      };

      const record = (label: string, runs: Map<string, Run>): void => {
        const row = summarize(label, runs);
        rows.push(row);
        const perMap = [...runs.entries()]
          .map(([name, run]) => `${name} ${run.final.total.toFixed(3)}`)
          .join(" · ");
        console.log(`${label.padEnd(56)} mean ${row.mean.toFixed(3)} (${perMap})`);
      };

      // The shipped player, to the letter: this is the baseline every posture
      // is compared with, and it must stay the reference even when it loses.
      const BASELINE_LABEL = "baseline · ws:shipped get:shipped houses:never order:shipped";
      record(BASELINE_LABEL, play("baseline", SHIPPED_TUNING, "never"));
      for (const candidate of CANDIDATES) {
        record(candidateLabel(candidate), play(candidateLabel(candidate), candidate.tuning, candidate.residence));
      }
      // Step114: the same switches with the order worked out every tick.
      for (const candidate of ADAPTIVE_CANDIDATES) {
        record(candidateLabel(candidate), play(candidateLabel(candidate), candidate.tuning, candidate.residence));
      }

      const ranked = [...rows].sort((a, b) => b.mean - a.mean || b.worst - a.worst);
      console.log(`\nStep107 leaderboard (${TICKS} ticks, ${MAPS.length} maps of 16x16):`);
      ranked.forEach((row, i) => {
        const base = row.runs.get("base")?.final;
        const slots = base?.rows.find((r) => r.id === "home")?.value ?? 0;
        const ladder = base?.rows.find((r) => r.id === "ladder")?.value ?? 0;
        const tools = base?.rows.find((r) => r.id === "tools")?.value ?? 0;
        const industry = base?.rows.find((r) => r.id === "industry")?.value ?? 0;
        const lost = base ? worstObjectives(base, 1)[0] : undefined;
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}` +
            ` (worst ${row.worst.toFixed(3)} on ${row.worstMap})  ${row.label}` +
            `  (base: pop ${base?.population ?? 0}, age ${base?.age ?? 0}, slots ${slots}, top rung ${ladder}, tools ${tools}, industry ${industry}` +
            `${lost ? `, biggest miss ${lost.id} −${lost.lost.toFixed(3)}` : ""})`,
        );
      });

      console.log("\nMid-run vs final (does the game hold?):");
      ranked.slice(0, 6).forEach((row) => {
        const cells = [...row.runs.entries()]
          .map(([name, run]) => `${name} ${run.mid.total.toFixed(3)}→${run.final.total.toFixed(3)}`)
          .join(" · ");
        console.log(`  ${row.label.padEnd(56)} ${cells}`);
      });

      // Step109: does the ranking survive stricter targets? Same games, same
      // states, only the targets moved. A posture that wins because a granary of
      // five ticks pays as much as a granary of forty is winning on the target,
      // not on the colony — this table is how the owner can see that before
      // deciding to move a declared target.
      const stricterRanked = rows
        .map((row) => summarize(row.label, row.runs, STRICTER))
        .sort((a, b) => b.mean - a.mean || b.worst - a.worst);
      console.log(
        `\nStep109 — the same ${rows.length * MAPS.length} games re-marked against stricter targets:`,
      );
      stricterRanked.slice(0, 10).forEach((row, i) => {
        console.log(
          `  ${String(i + 1).padStart(2)}. ${row.mean.toFixed(3)}` +
            ` (worst ${row.worst.toFixed(3)} on ${row.worstMap})  ${row.label}`,
        );
      });
      const rankOf = (label: string): number =>
        stricterRanked.findIndex((row) => row.label === label) + 1;
      console.log(
        `  shipped player: rank ${rankOf(BASELINE_LABEL)} of ${stricterRanked.length}` +
          ` (${stricterRanked[rankOf(BASELINE_LABEL) - 1]?.mean.toFixed(3) ?? "–"})`,
      );

      const best = ranked[0];
      if (!best) throw new Error("no run");
      console.log("\nBest posture:");
      console.log("  " + best.label);
      const bestBase = best.runs.get("base")?.final;
      if (bestBase) {
        console.log("  " + formatScore(bestBase));
        console.log(
          "  worst objectives: " +
            worstObjectives(bestBase)
              .map((r) => `${r.id} −${r.lost.toFixed(3)} (${r.value.toFixed(1)}/${r.goal})`)
              .join(", "),
        );
      }

      // Step109: how far past each target the winner actually is — value over
      // declared goal, so 1.00 means "just met" and 4.00 means "the target is a
      // quarter of what this colony already holds".
      console.log("\nStep109 — headroom of the best posture (value / declared target):");
      for (const [name, run] of best.runs) {
        const cells = run.final.rows
          .map((row) => `${row.id} ${(row.value / row.goal).toFixed(2)}`)
          .join(" · ");
        console.log(`  ${name.padEnd(7)} ${cells}`);
      }

      // Sanity only: the mark is a 0..1 sum over declared objectives, and
      // every map must have produced a living colony — a map where the
      // governor starves is a broken trial, not a finding about postures.
      // Whether the best posture beats the baseline is the report's finding,
      // not an assertion: a bench that fails when it learns nothing is useless.
      for (const row of rows) {
        expect(row.runs.size).toBe(MAPS.length);
        for (const [name, run] of row.runs) {
          expect(run.final.total, `${row.label} on ${name}`).toBeGreaterThan(0);
          // The mark is a sum of 8 products, so an exact 1 can land one ulp
          // above it; the weights' own sum is pinned by the Step107 guard.
          expect(run.final.total, `${row.label} on ${name}`).toBeLessThanOrEqual(1 + 1e-9);
          expect(run.final.population, `${row.label} starved on ${name}`).toBeGreaterThan(0);
          expect(run.mid.total, `${row.label} mid on ${name}`).toBeGreaterThan(0);
        }
      }
    },
    900000,
  );
});
