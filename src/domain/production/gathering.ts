import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { isActive } from "@/domain/building/building.js";
import { isRestingForTools } from "@/domain/building/tools.js";
import { cellKey, compareCellCoords } from "@/domain/shared/cells.js";
import { addFood } from "@/domain/resource/resource.js";
import { isLeanSeason } from "@/domain/season/season.js";
import {
  FOOD_GROUND_REGROWTH_TICKS,
  FOOD_GROUND_WINTER_REGROWTH_TICKS,
} from "@/content/gathering.js";

/**
 * Gathering (Step152, owner 2026-12-04). The Stone Age's food, on the law the
 * board already used for wood: a staffed post next to a FINITE deposit, a fixed
 * yield per tick, and a countdown.
 *
 * One colonist gathers 2 food/tick against a farm's 3 — the owner's call, and
 * the whole point of the age: a farm is strictly better per hand and never runs
 * out, so it is the thing the band wants, and gathering is what it does until it
 * can want it. No logistics scaling here (farms and wells are exempt for the
 * same reason): a subsistence post is judged by its ground, not by its road.
 */
/** Step167-ter (propriétaire, 2026-12-08) : « une hutte de cueillette en
 *  premier âge devrait être assez pour contenter un village au tout début ».
 *  Une hutte nourrit donc DEUX maisons (8 bouches) : à cinq bouches elle laisse
 *  +3/tick avant gâchis, et son rendement (8) passe la porte d'admission
 *  (population + 1), donc le sixième colon arrive sans deuxième poste.
 *
 *  La ferme reste l'amélioration (12/tick pour une main, contre 8, et un sol
 *  qui ne s'épuise pas), et la cueillette reste bornée par son terrain. */
export const FOOD_PER_GATHERING_HUT_PER_TICK = 8;

/**
 * The huts that really bring something back this tick: operational, awake,
 * staffed, and not resting for a tool. One predicate for the phase, the
 * forecast and the panel, so no surface can name a different set of workers.
 * Huts never rest in the lean season (only the fields do) — the ground is what
 * gives out, and that is the depletion countdown, not a calendar.
 */
function workingHuts(state: GameState): Building[] {
  const huts: Building[] = [];
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "gatheringHut" || !isActive(building) || !building.staffed) continue;
    if (isRestingForTools(state, building)) continue;
    huts.push(building);
  }
  return huts;
}

/** How many huts are feeding the colony this tick (the stats panel's reading). */
export function workingGatheringHuts(state: GameState): number {
  return workingHuts(state).length;
}

/**
 * Walking reach of a gathering hut (Step167-quater, owner: « byzarrement »).
 *
 * It used to be the four ORTHOGONAL neighbours — the wood camp's law, where the
 * post stands on the tree line. On a board whose berry patches are isolated
 * cells that read as one rule with a hidden cost: a hut one cell or one
 * diagonal away produced nothing, and the player found the valid cell by trial
 * and error (~11 % of free cells touched a patch, measured on the shipped
 * board). The hut now sends gatherers: every ground within two cells
 * (Manhattan, 12 cells) is hers, and the ones she can simply reach out to
 * (distance 1) still feed her best.
 */
export const FOOD_HUT_REACH = 2;

/** Share of the yield a ground at distance 2 pays, versus an adjacent one. */
export const FOOD_HUT_FAR_EFFICIENCY = 0.75;

interface ReachCell {
  x: number;
  y: number;
  distance: number;
}

/** Every cell a hut can walk to, nearest first, canonical order inside a ring. */
export function foodHutReachCells(x: number, y: number): ReachCell[] {
  const cells: ReachCell[] = [];
  for (let dy = -FOOD_HUT_REACH; dy <= FOOD_HUT_REACH; dy += 1) {
    for (let dx = -FOOD_HUT_REACH; dx <= FOOD_HUT_REACH; dx += 1) {
      const distance = Math.abs(dx) + Math.abs(dy);
      if (distance === 0 || distance > FOOD_HUT_REACH) continue;
      cells.push({ x: x + dx, y: y + dy, distance });
    }
  }
  return cells.sort((a, b) => a.distance - b.distance || compareCellCoords(a, b));
}

/** Units still lying on the cells around a hut, reach included. */
export function groundInReach(state: GameState, building: Building): number {
  let total = 0;
  for (const cell of foodHutReachCells(building.x, building.y)) {
    total += state.foodDeposits[cellKey(cell.x, cell.y)]?.remaining ?? 0;
  }
  return total;
}

/**
 * How one hut's 8 units are spread over the grounds she can walk to this tick
 * (PURE): the yield is shared by weight — adjacent grounds weigh 1, grounds two
 * cells away weigh 0.75 — with the remainder going to the nearest, then to the
 * canonical order. A saturated ground is skipped on the next pass, so a hut
 * standing between a rich patch and an empty one still fills its basket.
 *
 * `reserved` is what the huts applied before this one already take from the
 * same grounds: a ground is only as deep as what nobody has claimed yet, which
 * is what keeps the forecast from promising one patch to two huts (Step167-
 * quinquies, measured: ground 5, two huts, forecast 10, harvest 5).
 *
 * Sharing matters: before, a hut drank one neighbour dry while four others
 * stood untouched, which is what made a patch last about a minute of real time.
 */
function hutTakePlan(
  state: GameState,
  building: Building,
  reserved: ReadonlyMap<string, number>,
): Array<{ x: number; y: number; amount: number }> {
  const cells = foodHutReachCells(building.x, building.y)
    .map((cell) => ({
      ...cell,
      remaining:
        (state.foodDeposits[cellKey(cell.x, cell.y)]?.remaining ?? 0) -
        (reserved.get(cellKey(cell.x, cell.y)) ?? 0),
    }))
    .filter((cell) => cell.remaining > 0);
  const taken = new Map<string, number>();
  let budget = FOOD_PER_GATHERING_HUT_PER_TICK;

  while (budget > 0) {
    const open = cells.filter(
      (cell) => cell.remaining > (taken.get(cellKey(cell.x, cell.y)) ?? 0),
    );
    if (open.length === 0) break;

    const weights = open.map((cell) =>
      cell.distance === 1 ? 1 : FOOD_HUT_FAR_EFFICIENCY,
    );
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    const quotas = weights.map((weight) => (budget * weight) / weightSum);
    const grants = quotas.map((quota) => Math.floor(quota));
    let left = budget - grants.reduce((sum, grant) => sum + grant, 0);
    const byRemainder = quotas
      .map((quota, index) => ({ index, fraction: quota - Math.floor(quota) }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    for (const { index } of byRemainder) {
      if (left <= 0) break;
      grants[index] = (grants[index] ?? 0) + 1;
      left -= 1;
    }

    let progressed = false;
    for (const [index, cell] of open.entries()) {
      const key = cellKey(cell.x, cell.y);
      const already = taken.get(key) ?? 0;
      const room = cell.remaining - already;
      const grant = Math.min(grants[index] ?? 0, room);
      if (grant <= 0) continue;
      taken.set(key, already + grant);
      budget -= grant;
      progressed = true;
    }
    if (!progressed) break;
  }

  return cells
    .map((cell) => ({
      x: cell.x,
      y: cell.y,
      amount: taken.get(cellKey(cell.x, cell.y)) ?? 0,
    }))
    .filter((cell) => cell.amount > 0);
}

/**
 * The tick's full gathering plan (PURE): every working hut, in the order the
 * phase applies them — canonical cell order, so two huts sharing a patch always
 * resolve the same way whatever the insertion order of the buildings map — and
 * with each hut's quote already net of what the preceding ones take.
 *
 * ONE function for the forecast and the harvest (Step167-quinquies). They used
 * to plan each hut alone, and the sum of the parts could exceed the whole: two
 * huts over a ground of 5 announced 10 and delivered 5.
 */
function hutTakePlans(
  state: GameState,
): Array<{ hut: Building; cells: Array<{ x: number; y: number; amount: number }> }> {
  const huts = workingHuts(state).sort(compareCellCoords);
  const reserved = new Map<string, number>();
  return huts.map((hut) => {
    const cells = hutTakePlan(state, hut, reserved);
    for (const cell of cells) {
      const key = cellKey(cell.x, cell.y);
      reserved.set(key, (reserved.get(key) ?? 0) + cell.amount);
    }
    return { hut, cells };
  });
}

/**
 * What the huts will bring in on the coming tick (PURE): the nominal yield,
 * capped by the ground each one reaches and by what the huts before it took.
 * This is the number every forecast reads — the food panel, the granary
 * countdown, the reserve doctrine — so a projection can never promise berries
 * the ground no longer holds, nor the same berry to two huts.
 */
export function gatheringYieldForTick(state: GameState): number {
  let produced = 0;
  for (const { cells } of hutTakePlans(state)) {
    produced += cells.reduce((sum, cell) => sum + cell.amount, 0);
  }
  return produced;
}

/**
 * Tick phase: the staffed huts take from their grounds and the food lands in
 * the granary. Returns what was actually gathered (never more than the grounds
 * hold) — the same "no ex-nihilo" contract as wood extraction.
 */
export function produceGatheredFood(state: GameState): number {
  let taken = 0;
  for (const plan of hutTakePlans(state)) {
    for (const cell of plan.cells) {
      const deposit = state.foodDeposits[cellKey(cell.x, cell.y)];
      if (!deposit) continue;
      const amount = Math.min(cell.amount, deposit.remaining);
      if (amount <= 0) continue;
      deposit.remaining -= amount;
      taken += amount;
    }
  }
  addFood(state.resources, taken);
  return taken;
}

/**
 * The land's own clock. Every ground cell below its ceiling gains one unit on
 * the regrowth beat — slow enough that no band can grow on it, fast enough that
 * an abandoned ground feeds a smaller band later instead of staying sterile
 * forever (owner: « les coins épuisés se renouvellent au fil du temps »).
 *
 * The lean season changes the BEAT, not the ground (owner 2026-12-04): the same
 * bushes stay, they simply germinate twice as slowly
 * (`FOOD_GROUND_WINTER_REGROWTH_TICKS`), which is what "le sol devient moins
 * fertile" costs in the model. Nothing is ever removed from a patch by the
 * weather — the harvest's winter loss is the granary surcharge, not the bush.
 */
export function regrowFoodGrounds(state: GameState): number {
  const interval = isLeanSeason(state.tick)
    ? FOOD_GROUND_WINTER_REGROWTH_TICKS
    : FOOD_GROUND_REGROWTH_TICKS;
  if (state.tick % interval !== 0) return 0;
  let grown = 0;
  for (const deposit of Object.values(state.foodDeposits)) {
    if (deposit.remaining >= deposit.capacity) continue;
    deposit.remaining += 1;
    grown += 1;
  }
  return grown;
}
