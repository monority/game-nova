/**
 * Les bandes de repos du joueur de banc : cinq règles, une par fonction.
 *
 * Extraites de `selfplay.governor.ts` le 2026-12-05, où elles vivaient dans un
 * `manageMothballs` de 225 lignes. La couture n'est pas la longueur, c'est la
 * DÉCISION : chaque fonction ci-dessous répond à une question différente, sur
 * un motif différent, et peut être lue sans connaître les quatre autres.
 *
 * L'ordre d'application, lui, reste dans `manageMothballs` (gouverneur) : c'est
 * lui qui décide qui parle en premier, et c'est la seule chose que la découpe
 * devait laisser au même endroit. Preuve que la découpe ne change rien :
 * la trace de cinq parties est identique ligne pour ligne avant/après.
 */
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import type { Building } from "@/domain/building/building.js";
import { isActive } from "@/domain/building/building.js";
import { foodProductionPerTick, nominalWaterPerWell } from "@/domain/production/production.js";
import { buildingMaterialCost } from "@/content/buildings.js";
import { moneyExists } from "@/domain/economy/economy.js";
import { planFoodReserve, type FoodReservePlan } from "@/domain/storage/reserve.js";
import { waterCapacity } from "@/domain/storage/storage.js";
import { TOOLS_PER_WORKSHOP_BATCH } from "@/domain/building/tools.js";
import { WOOD_PER_PLANK_BATCH } from "@/domain/production/transformation.js";
import { buildLogisticsMap } from "@/domain/logistics/logistics.js";
import {
  projectedExtraction,
  WOOD_PER_LUMBER_CAMP_PER_TICK,
} from "@/domain/production/extraction.js";
import type { GovernorTuning, WoodWakeCap } from "./selfplay.governor.js";
import { farmsForAgeFoodGoal } from "./selfplay.stoneage.js";

export interface MothballReport {
  guardUrgent: boolean;
  guardWoken: number;
  /**
   * Step123 — la décision du plafond bois, telle qu'elle est prise, dans l'unité
   * qui décide : des ateliers.
   *
   *  - `gapShops` : `min(ateliers, ceil(short / 4))` — ce que la garde
   *    demanderait sans plafond ;
   *  - `woodCapShops` : `floor(wood / 2)` — la borne lue sur le stock ;
   *  - `needed` : le minimum des deux, donc ce que la garde réveille au plus ;
   *  - `capBinding` : vrai quand le bois, et non le déficit, est la borne ;
   *  - `prevented` : ateliers que le plafond interdit (`gapShops − needed`),
   *    zéro quand il ne mord pas.
   *
   * Tous à zéro hors décision de la garde (`shipped`, `rungOnly`, ou loin de la
   * facture) : ce sont des mesures de la décision, pas des propriétés du monde.
   */
  guardGapShops: number;
  guardWoodCapShops: number;
  guardNeeded: number;
  guardCapBinding: boolean;
  guardPrevented: number;
  /** Step123 — quelle borne a été lue (`stock`/`projected`/`gap`). */
  guardWoodWakeCap: WoodWakeCap;
}

/** Ce que les bandes ont besoin de savoir du monde, lu une fois par le gouverneur. */
export interface MothballContext {
  tuning: GovernorTuning;
  /** Le déficit de la facture d'outils, ou `null` hors politique de garde. */
  billShort: number | null;
  /** La garde outil réclame-t-elle les ateliers ? */
  guardWorkshops: boolean;
  woodWakeCap: WoodWakeCap;
}

/** Ordre canonique : de haut en bas, puis de gauche à droite. */
const byPosition = (a: Building, b: Building): number => a.y - b.y || a.x - b.x;

const rest = (state: GameState, b: Building): void => {
  applyCommand(state, { kind: "setBuildingActive", id: b.id, active: false });
};

const wake = (state: GameState, b: Building): boolean =>
  applyCommand(state, { kind: "setBuildingActive", id: b.id, active: true }).ok;

/**
 * Coupe que les camps STAFFÉS d'aujourd'hui apporteront au prochain tick — la
 * même lecture que le budget d'affectation, bornée par la logistique et le
 * gisement. Les deux camps d'un même gisement peuvent se surestimer : c'est une
 * borne haute assumée (voir `projectedExtraction`). Lecture pure.
 */
function projectedCampCut(state: GameState): number {
  const map = buildLogisticsMap(state);
  let cut = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.type !== "lumberCamp" || !isActive(b) || !b.staffed) continue;
    cut += projectedExtraction(state, b, state.woodDeposits, WOOD_PER_LUMBER_CAMP_PER_TICK, map);
  }
  return cut;
}

/**
 * Bande de l'eau — et la garde outil, qui est son exception.
 *
 * Water triage (Step065): with no market draining the granary, food sits high,
 * so the food triage never fires and the workforce ends up in workshops while
 * the cistern empties. Rest industry first — it is the only workplace that
 * earns without keeping anyone alive — then revive it once the cistern is
 * comfortable again.
 *
 * Step085 (measured 2026-11-17): the band below cannot wake industry in the
 * healthy regime, and the posture it leaves behind is DOMINATED. The growing
 * line ends with all 4 workshops dormant from t≈400 with commerce 0, on
 * +4/tick and pollution 37 — not because they are off the road (4/4 are
 * adjacent to a road, 71 road cells) but because the cistern never holds
 * `pop * 2` water once production equals consumption (86 for 86 mouths, the
 * stock living at 0-1). Waking them at t=1500 costs no water (production stays
 * 86, pressure 0, no well loses its worker: staffed 66 → 70) and pays +12/tick,
 * but pollutes to 100 because the parks are asleep on their own band; waking
 * both is stable at +9/tick with pollution 0 (57 → 1894 in 200 ticks, planks 38
 * until the wood runs out). The other bands were swept and are dead but
 * harmless (wells never rest, parks cannot wake while nothing emits, the food
 * triage rest frees an already-idle worker at pop 86). Past t=1500 both
 * postures are linear and unbounded (dormant +4.00/tick, industry+parks
 * +9.02/tick to t=3500): the posture sets the slope of a stock nothing
 * consumes, since growth is the only sink and this line caps it. Left unchanged
 * on purpose: which posture the colony ends in is a design call, measured both
 * ways in docs/STATE.md.
 */
function workshopBand(
  state: GameState,
  ctx: MothballContext,
  reserve: FoodReservePlan,
): MothballReport {
  const pop = state.population;
  const workshops = Object.values(state.buildings)
    .filter((b) => b.type === "workshop")
    .sort(byPosition);  const counters = freshBillCounters();
  // Step107: the input shortage is what makes a dormant workshop the wrong
  // answer — it is the only building that turns wood into planks and planks
  // into tools, so a colony that rests it for lack of a comfortable cistern
  // can never make the next rung's tools. The shipped band is untouched.
  const shortsInputs =
    state.resources.wood < pop * 2 ||
    state.resources.planks < pop ||
    state.resources.tools < pop;
  const wells = Object.values(state.buildings).filter((b) => b.type === "well").length;
  // The wake band asks for two ticks of water in the cistern. That target
  // presupposes a cistern that can HOLD two ticks; where it cannot (`pop * 2`
  // above the storage capacity) the band can never fire, so the rest it follows
  // is permanent by construction — the vacuity this file refuses elsewhere.
  const comfortTarget = pop * 2 > waterCapacity(state) ? pop : pop * 2;
  const growthBill = Math.max(
    buildingMaterialCost("well", state.age).planks,
    buildingMaterialCost("farm", state.age).planks,
  );
  // `<=`, pas `<` (mesuré le 2026-12-05). Une couverture EXACTE n'est pas une
  // couverture : le stock finit chaque tick à zéro, donc la bande d'eau couche
  // les ateliers et l'exception ci-dessous ne voyait pas la boucle (Step107).
  const mouthsUncovered =
    wells * nominalWaterPerWell(state) <= pop || foodProductionPerTick(state) < pop;
  const reserveShort = reserve.autonomy < reserve.targetTicks;
  const plankDeadlock =
    state.age >= 2 &&
    (mouthsUncovered || reserveShort) &&
    state.resources.planks <= growthBill &&
    state.resources.wood >= WOOD_PER_PLANK_BATCH;
  if (ctx.guardWorkshops && ctx.billShort !== null) {
    awakenForBill(state, ctx, workshops, counters);
  } else if (plankDeadlock) {
    keepOneAwake(state, workshops);
  } else if (state.resources.water < pop && !ctx.guardWorkshops) restAll(state, workshops);
  else if (
    state.resources.water > comfortTarget ||
    (ctx.tuning.workshops === "managed" && shortsInputs)
  ) {
    wakeAll(state, workshops);
  }
  return {
    guardUrgent: ctx.guardWorkshops,
    guardWoken: counters.woken,
    guardGapShops: counters.gapShops,
    guardWoodCapShops: counters.woodCapShops,
    guardNeeded: counters.needed,
    guardCapBinding: counters.capBinding,
    guardPrevented: counters.prevented,
    guardWoodWakeCap: ctx.woodWakeCap,
  };
}

/** Les compteurs de la garde outil, tenus là où la décision est prise. */
interface BillCounters {
  woken: number;
  gapShops: number;
  woodCapShops: number;
  needed: number;
  capBinding: boolean;
  prevented: number;
}

function freshBillCounters(): BillCounters {
  return { woken: 0, gapShops: 0, woodCapShops: 0, needed: 0, capBinding: false, prevented: 0 };
}

/**
 * La garde outil : réveille ce que le déficit demande, borné par le bois.
 *
 * The guard, and only the guard's own reason for waking a workshop: the
 * reserve. It never rests anything (the water band may not touch the tool
 * source this close to a bill) and it tops the awake set up to the batches the
 * gap actually needs, in canonical order, never past the wood that can feed
 * them — a workshop that cannot transform still owes its tool.
 *
 * Sound because the staffing order serves farms and wells BEFORE workshops
 * (src/domain/jobs/jobs.ts, `staffPriority`): waking a workshop takes a free
 * hand, never a well's.
 *
 * Step123 : les deux bornes sont gardées séparées. Le plafond bois n'est PAS la
 * physique redite : `transformingWorkshops` lit le bois de la phase 4, alors
 * que cette lecture-ci est prise avant le tick, donc avant la coupe du camp et
 * avant l'affectation — mesurer l'écart est le but de l'étape.
 */
function awakenForBill(
  state: GameState,
  ctx: MothballContext,
  workshops: Building[],
  counters: BillCounters,
): void {
  const short = ctx.billShort;
  if (short === null) return;
  const gapShops = Math.min(workshops.length, Math.ceil(short / TOOLS_PER_WORKSHOP_BATCH));
  const woodCapShops =
    ctx.woodWakeCap === "gap"
      ? gapShops
      : ctx.woodWakeCap === "projected"
        ? Math.floor((state.resources.wood + projectedCampCut(state)) / WOOD_PER_PLANK_BATCH)
        : Math.floor(state.resources.wood / WOOD_PER_PLANK_BATCH);
  const needed = Math.min(gapShops, woodCapShops);
  counters.gapShops = gapShops;
  counters.woodCapShops = woodCapShops;
  counters.needed = needed;
  counters.capBinding = woodCapShops < gapShops;
  counters.prevented = gapShops - needed;
  let awake = 0;
  for (const b of workshops) if (b.active) awake += 1;
  for (const b of workshops) {
    if (awake >= needed) break;
    if (b.active) continue;
    if (wake(state, b)) counters.woken += 1;
    awake += 1;
  }
}

/**
 * Le verrou de planches : une seule maison à planches reste debout.
 *
 * The exception has to WAKE and not merely spare: by the time it is read, the
 * band has already rested every workshop, so "leave one standing" left zero of
 * them (measured: 0 of 3 awake for 1050 ticks, planks parked at 2, pop parked
 * at the cap). Exactly one, the first by position — a second one would owe a
 * second hand for nothing at this price.
 */
function keepOneAwake(state: GameState, workshops: Building[]): void {
  const awake = workshops.filter((b) => b.active);
  if (awake.length === 0) {
    const first = workshops[0];
    if (first) wake(state, first);
  }
  for (const b of awake.slice(1)) rest(state, b);
}

function restAll(state: GameState, workshops: Building[]): void {
  for (const b of workshops) if (b.active) rest(state, b);
}

function wakeAll(state: GameState, workshops: Building[]): void {
  for (const b of workshops) if (!b.active) wake(state, b);
}

/**
 * Bande des fermes — Reserve doctrine (Step068): the farm count is whatever
 * holds the target reserve, so there is no separate "rest a farm when food is
 * high" rule any more — at 3%/tick stock and production are coupled, and two
 * thresholds fighting each other would toggle farms every tick.
 */
function farmsBand(state: GameState, reserve: FoodReservePlan): void {
  // Step154 : la même cible que le groupe de croissance. La bande suivait la
  // seule doctrine annuelle (`reserve.farms`) et reposait la ferme que le
  // joueur venait de poser pour atteindre le stock de l'âge — mesuré : cinq
  // fermes bâties, quatre actives, vingt nourritures de production, le grenier
  // bloqué à 75 pour une porte qui en demandait 120. Une cible, un chiffre : la doctrine, ou
  // le jalon quand il demande davantage.
  const target = Math.max(reserve.farms, farmsForAgeFoodGoal(state));
  const activeFarms = Object.values(state.buildings)
    .filter((f) => f.type === "farm" && f.active)
    .sort(byPosition);
  if (activeFarms.length > target) {
    for (const f of activeFarms.slice(target)) rest(state, f);
  } else if (activeFarms.length < target) {
    const resting = Object.values(state.buildings)
      .filter((f) => f.type === "farm" && !f.active)
      .sort(byPosition);
    for (const f of resting.slice(0, target - activeFarms.length)) wake(state, f);
  }
}

/**
 * Step152 — la main qui manque. Dix bouches remplissent dix postes (cinq huttes
 * de cueillette, cinq puits) : le camp qui apporterait le bois n'a personne, et
 * sans bois il n'y a ni ferme ni maison. Mesuré sur l'ouverture livrée : le
 * banc construisait son camp et restait à 0 bois jusqu'à la mort de la colonie.
 * Une bande compétente couche une hutte pour ouvrir la chaîne ; la ferme que le
 * camp paie (trois bouches par main contre deux) prend la suite, hutte par
 * hutte.
 */
function standDownHuts(state: GameState): void {
  if (moneyExists(state) || state.population === 0) return;
  const huts = Object.values(state.buildings)
    .filter((b) => b.type === "gatheringHut" && b.active)
    .sort(byPosition);
  const idleWood = Object.values(state.buildings).some(
    (b) => b.type === "lumberCamp" && b.active && !b.staffed,
  );
  const idleFarm = Object.values(state.buildings).some(
    (b) => b.type === "farm" && b.active && !b.staffed,
  );
  const needed = (idleWood ? 1 : 0) + (idleFarm ? 1 : 0);
  const standDown = Math.min(needed, Math.max(0, huts.length - 1));
  for (const hut of huts.slice(0, standDown)) rest(state, hut);
}

/**
 * Les bandes de fin : extracteurs, puits, parcs — une par motif.
 *
 * Food triage first: rest wood/stone getters so workers flow deterministically
 * to farms next tick. Workshops keep earning and parks keep absorbing.
 * The floor is ticks of consumption (Step068), not the old `pop + 4` offset,
 * which meant a different autonomy at every population.
 *
 * WELLS ARE OUT of the food triage (Step084, measured 2026-11-17). The rule was
 * written when its own comment could say "water shortage pauses admission but
 * never kills": because of that, it rested wells too, and the workforce went to
 * the farms. Steps 078-082 changed the price of a dry cistern (pressure, crisis
 * bills, departures), and the rule also disarmed Step081's reserve — an
 * inactive well is not an eligible workplace, so the reserve has nothing to
 * staff. Measured on the growing line (housing 240, growth 86): at t=1500 food
 * 80 sat under a floor of pop 53 x 2 = 106, all 29 wells were rested, water
 * production fell to 0, pressure reached 100 and 53 colonists went unserved
 * while the treasury was drained by the bill. A colony short of food still has
 * to drink, so wells follow their own band below, which already rests them
 * above `pop * 4 + 8`.
 */
function tailBands(state: GameState, reserve: FoodReservePlan, tuning: GovernorTuning): void {
  const pop = state.population;
  for (const b of Object.values(state.buildings)) {
    if (b.type === "lumberCamp" || b.type === "quarry") {
      const thin = state.resources.food < reserve.triageFloor;
      // Step107: "thin" is not the same as "starving". The shipped rule rests
      // the getters whenever the granary is under two ticks of food and never
      // wakes them, so a colony sitting at its (correct) reserve keeps the
      // whole wood chain asleep forever. A managed player rests them only on a
      // structural gap — the granary thin AND production under consumption —
      // and puts them back to work once production carries the mouths.
      const structuralGap = foodProductionPerTick(state) < state.population;
      // Step161: the stock player reads the granary, not the rate. `managed`
      // rests the chain the moment production falls under the mouths — which is
      // the normal state of a colony living at its reserve, and exactly how the
      // Age-3 tool bill found a wood stock of zero. `stock` keeps the hands on
      // the chain while there is food left to spend, and rests them only on an
      // EMPTY granary, where the hands belong to the farms.
      const stockGap = state.resources.food <= 0;
      const restNow =
        tuning.getters === "shipped"
          ? thin
          : tuning.getters === "managed"
            ? thin && structuralGap
            : thin && stockGap;
      if (restNow) {
        if (b.active) rest(state, b);
        continue;
      }
      if (tuning.getters !== "shipped" && !b.active) wake(state, b);
      continue;
    }
    if (b.type === "well") {
      if (b.active && state.resources.water > pop * 4 + 8) rest(state, b);
      else if (!b.active && state.resources.water < pop * 2 + 3) wake(state, b);
    }
    if (b.type === "park") {
      if (b.active && state.pollution < 40) rest(state, b);
      else if (!b.active && state.pollution > 60) wake(state, b);
    }
  }
}

/**
 * Applique les cinq bandes dans l'ordre que le gouverneur a toujours suivi :
 * ateliers (eau + garde), fermes (réserve), huttes (main), puis la queue.
 */
export function applyMothballBands(state: GameState, ctx: MothballContext): MothballReport {
  // Lu avant la première bande, comme avant la découpe : `planFoodReserve`
  // compte les fermes actives, et l'ordre de lecture compte si une bande en
  // repose une.
  const reserve = planFoodReserve(state);
  const report = workshopBand(state, ctx, reserve);
  farmsBand(state, reserve);
  standDownHuts(state);
  tailBands(state, reserve, ctx.tuning);
  return report;
}
