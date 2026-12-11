import type { GameState } from "@/domain/simulation/state.js";
import { isAdjacentToCells } from "@/domain/network/network.js";
import { allRoadCells } from "@/domain/road/road.js";
import { countActiveOfType, isActive } from "@/domain/building/building.js";
import type { BuildingType } from "@/content/buildings.js";
import { addMoney } from "@/domain/resource/resource.js";
import { techLevel } from "@/domain/progression/progression.js";
import { isEventActive } from "@/domain/events/events.js";

/**
 * Step001 money model: revenue = 1 tax/inhabitant + 2 commerce per
 * road-connected operational Workshop; maintenance = 1 per operational
 * building (roads excluded).
 * The treasury is uncapped, clamped >= 0 (accounted, not stored goods).
 * Same-tick revenue lands during the tick, before subsequent commands.
 *
 * Step065 (owner decision): the market — the Age 2 food-for-money trade —
 * is REMOVED. Money now comes from taxes and from the settlement's trade
 * (workshop commerce + the plank throughput bonus), never from selling the
 * granary.
 *
 * Commerce stays staffing-independent on purpose: it is the settlement's
 * trade volume, not a workshop's output (Step001 calibration). Making it
 * require staffing was measured as an alternative (Step065 probe) and
 * rejected: the D2 opening (10 workers / 12 workplaces) would fall to
 * -2/tick and freeze the treasury at t=120 — it needs a D2 re-anchor first.
 */

/**
 * MONEY DOES NOT EXIST IN THE STONE AGE (owner, 2026-12-04: « l'argent n'existe
 * pas à l'âge de pierre. Ce n'est pas logique »).
 *
 * Age 1 is a barter economy: nothing is paid in money and nothing earns any.
 * The treasury is minted when the settlement enters Age 2, which is also the
 * age that unlocks the workshop — the building that turns work into a traded
 * good. Every rule below reads this gate instead of the age number, so there is
 * one place to change when a later age mints something else.
 */
export const MONEY_START_AGE = 2;

export function moneyExists(state: GameState): boolean {
  return state.age >= MONEY_START_AGE;
}

export const TAX_PER_INHABITANT_PER_TICK = 1;
export const COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK = 2;
/**
 * Throughput bonus (D3/D6 re-anchoring, Step012): +1 per plank actually
 * produced this tick — commerce grows with real transformation work.
 * The 2/tick connection base is unchanged (vacant workshops still earn
 * their calibrated floor).
 */
export const COMMERCE_PER_PLANK_PRODUCED_PER_TICK = 1;
/**
 * Workshop base commerce unlocks at population 8 (Step021 D2 contract):
 * a settlement trades. Below the threshold, connected workshops earn no
 * base floor; the plank throughput bonus stays always-on (production work
 * pays from the first plank, and the camp chain already gates it).
 */
export const MIN_POP_FOR_COMMERCE = 8;

function commerceUnlocked(state: GameState): boolean {
  return state.population >= MIN_POP_FOR_COMMERCE;
}
export const MAINTENANCE_PER_OPERATIONAL_BUILDING_PER_TICK = 1;

/**
 * L'entretien commence à l'âge 3 (propriétaire, 2026-12-05 : « l'entretien
 * commencera plus tard aussi »).
 *
 * Mesure qui a motivé la décision : une colonie qui entre en âge 2 sans un sou
 * paie tout de suite 30 $/tick d'entretien pour 16 $/tick d'impôts, et les
 * routes payantes de l'âge 2 la laissent sans le moindre moyen de construire —
 * donc de gagner. Arrivée en âge 2, elle est insolvable PAR CONSTRUCTION.
 *
 * L'âge 2 est l'âge où l'on découvre le commerce ; le faire payer avant qu'il
 * ait produit quoi que ce soit était une dette posée sur le premier jour d'un
 * métier. À l'âge 3, les ateliers tournent, les planches se vendent, et la
 * facture a un revenu en face.
 */
const MAINTENANCE_START_AGE = 3;

/**
 * Tax quality (Step112, owner decision 2026-11-26: "les impôts rapportent plus
 * en fonction du nombre de maisons / de la qualité de l'impôt").
 *
 * A house pays a per-head tax (unchanged, 1/inhabitant) AND a quality tax of
 * one money per level above the first: level 1 pays nothing extra, level 2 one,
 * level 3 two. Two properties made this the shape rather than a flat per-house
 * fee:
 *
 *   - the opening does not move. Every house starts at level 1, so a colony
 *     that never buys a rung earns exactly what it earned before this constant
 *     existed — no pin, no reference line, no measured wall changes;
 *   - it answers the finding Step111 recorded. The ladder was a pure cost: a
 *     rung buys one bed and, in money, nothing at all. Now the stone a player
 *     spends on masonry is repaid by the tax roll, so height competes with
 *     sprawl on the same board — and sprawl still wins on beds per stone,
 *     which is the trade-off the ladder is supposed to pose.
 *
 * Only operational, non-mothballed houses pay (mothballing already removes
 * their housing and their upkeep exemption, Step009).
 */
export const TAX_PER_RESIDENCE_LEVEL_ABOVE_FIRST_PER_TICK = 1;

/** Active buildings of one type that have road access. */
function countConnectedOfType(state: GameState, type: BuildingType): number {
  const roadCells = allRoadCells(state.roads);
  return countActiveOfType(state.buildings, type, (building) =>
    isAdjacentToCells(roadCells, building.x, building.y),
  );
}

export function connectedWorkshops(state: GameState): number {
  return countConnectedOfType(state, "workshop");
}

/**
 * Pure per-tick money projections — the single source of truth for the
 * money model (Step028): the simulation phases and the derived stats /
 * alerts views compute from these, so UI and simulation cannot drift.
 */

/** The quality half of the tax roll: one money per level a house gained. */
function residenceTaxPerTick(state: GameState): number {
  let quality = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type !== "residence") continue;
    if (!isActive(building)) continue;
    const gained = Math.max(0, building.level - 1);
    quality += gained * TAX_PER_RESIDENCE_LEVEL_ABOVE_FIRST_PER_TICK;
  }
  return quality;
}

/**
 * Taxes: 1 money per inhabitant per tick, plus the houses' quality (Step112).
 * Zero in Age 1: a stone-age settlement takes no tribute, it has no money to
 * take it in.
 */
export function taxesPerTick(state: GameState): number {
  if (!moneyExists(state)) return 0;
  return state.population * TAX_PER_INHABITANT_PER_TICK + residenceTaxPerTick(state);
}

/**
 * Commerce per tick: connection base (population-gated, Step021) plus the
 * tradeRoutes tech bonus, plus the plank throughput bonus (always on).
 * Workshops are EXEMPT from logistics efficiency (Step050 calibration —
 * core-placed; the V2 network storage scope revisits this).
 * `planksProducedThisTick` is the actual transformation output this tick.
 */
/**
 * What one connected workshop banks per tick, before the trade-closure floor:
 * the base plus the `tradeRoutes` lever (+1 per tech). Exported so the player's
 * tech line (`ui/copy/techs.ts`) can be checked against the law it describes
 * instead of copying the number (Step179, lot 2).
 */
export function commercePerWorkshop(state: GameState): number {
  return COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK + techLevel(state, "workshopCommerce");
}

export function commercePerTick(state: GameState, planksProducedThisTick = 0): number {
  // No money in Age 1: the plank bonus is the only commerce line that could
  // speak there, and nothing transforms planks before the workshop unlocks.
  if (!moneyExists(state)) return 0;
  const perWorkshop = commercePerWorkshop(state);
  // Closed trade routes (Step047), P2 (Step049): the connection floor runs
  // at HALF (rounded up, so tech keeps its edge) instead of being fully
  // suspended — the aléa slows banking without cutting the only income
  // line. The plank throughput bonus stays always-on: real work still pays.
  const closed = isEventActive(state, "tradeClosure");
  const floorPerWorkshop = closed ? Math.ceil(perWorkshop / 2) : perWorkshop;
  const floor = commerceUnlocked(state)
    ? connectedWorkshops(state) * floorPerWorkshop
    : 0;
  return floor + planksProducedThisTick * COMMERCE_PER_PLANK_PRODUCED_PER_TICK;
}

/**
 * Maintenance owed per tick: non-exempt operational buildings (Step028
 * shared). Nothing is owed in Age 1 — there is no money to owe it in.
 */
export function maintenancePerTick(state: GameState): number {
  if (state.age < MAINTENANCE_START_AGE) return 0;
  return operationalBuildingCount(state) * MAINTENANCE_PER_OPERATIONAL_BUILDING_PER_TICK;
}

export function collectRevenue(
  state: GameState,
  planksProducedThisTick = 0,
): { taxes: number; commerce: number } {
  const taxes = taxesPerTick(state);
  const commerce = commercePerTick(state, planksProducedThisTick);
  addMoney(state.resources, taxes + commerce);
  return { taxes, commerce };
}

export function operationalBuildingCount(state: GameState): number {
  let count = 0;
  for (const building of Object.values(state.buildings)) {
    // deactivated (mothballed) buildings pay no maintenance (Step009)
    if (isActive(building) && !isMaintenanceExempt(building)) count += 1;
  }
  return count;
}

/**
 * The Colony Center anchor is operational but does NOT pay uniform
 * maintenance (Step004): billing the recovery capability itself would be
 * an economy-balancing change.
 */
function isMaintenanceExempt(building: { type: string }): boolean {
  // Housing is infrastructure, not industry (Step021 D2 contract):
  // residences never pay upkeep, mirroring the anchor exemption.
  // Mothballing still removes their housing and jobs as before.
  return building.type === "colonyCenter" || building.type === "residence";
}
