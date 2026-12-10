import type { GameState } from "@/domain/simulation/state.js";
import { addMoney } from "@/domain/resource/resource.js";
import { waterEmergencyCost, waterServed } from "@/domain/water/water.js";
import { waterProductionPerTick } from "@/domain/production/production.js";
import { maintenancePerTick, moneyExists } from "./economy.js";

/**
 * Les FACTURES de la colonie (Step170, extraites de `economy.ts` : 308 lignes
 * faisaient deux métiers).
 *
 * `economy.ts` dit ce que la colonie GAGNE et ce que coûte un bâtiment ;
 * ce module-ci prélève — entretien, eau d'urgence, entassement — et rend ce
 * qu'il a réellement pris. La dépendance ne va que dans un sens, donc aucun
 * cycle : une facture lit les tarifs, elle ne les décide pas.
 */

/**
 * Crowding (Step072): what a settlement costs its people, beyond the buildings.
 *
 * Measured on the self-play line at pop 24 with 54 buildings: taxes 24 +
 * commerce 12 − maintenance 29 = **+7 money per tick with nothing left to
 * buy**, so the treasury rose for ever (5 561 at tick 1500 and climbing). Money
 * is a currency only while it is scarce, and a fixed upkeep against a growing
 * town cannot keep it scarce.
 *
 * The charge starts ABOVE THE FOUNDING STOCK (D2 ships 10 colonists) and costs
 * one money per FIVE of them: nothing at pop 10 — the opening keeps the surplus
 * it needs to build with, measured as +3/tick — 2 at pop 24, 7 at pop 45, 15 at
 * pop 86.
 *
 * The divisor is set by GROWTH, not by the pile, and that is a trade-off worth
 * recording. Swept on the same self-play run (capacity 240 / capacity 24, money
 * at tick 1500):
 *   /3 → pop 30, treasury 0 — the charge ate the surplus that digs wells, and
 *        the settlement froze three colonists short of its housing;
 *   /4 → pop 47, treasury 0, water 0 — same wall, a little later;
 *   /5 → pop 86 (the harness ceiling), 4 870 — growth intact, the pile cut
 *        from 5 561 to 3 685 at the capped colony;
 *   none → pop 86, 21 846 and rising, i.e. the runaway this charge exists for.
 * So the charge cannot both flatten a capped colony and leave a thin one able
 * to grow: any figure near the endgame surplus (+7/tick) also cancels the
 * margin a mid-size settlement lives on.
 * Paid with the maintenance, in the same phase.
 *
 * Re-measured 2026-11-17 on the same governor, because the water line landed
 * in between and invalidated the "capital question" this comment used to end
 * on. At the harness's own pop-24 cap the colony holds 1750 money and 226
 * planks and earns +3/tick (taxes 24 + commerce 12 − upkeep 31 − people 2),
 * with plank production at 0 (wood 1) — so the planks are stranded, not
 * throughput, and a pile here means the colony has stopped building. Let it
 * grow to its ceiling (housing 240) and the treasury never piles: 61 money at
 * t=400, 57 at t=1500, +4/tick standing (86 taxes + 0 commerce − 67 upkeep −
 * 15 people), every coin having gone into 86 residences, 43 wells and 23 farms.
 * The surplus is a flow, not a stock — there is no sink to add.
 *
 * The crisis this comment first recorded on that line (money 0, water
 * production 0, pressure 100, 53 colonists unserved) was the GOVERNOR, not the
 * game: its food triage rested every well once food fell under pop × 2, which
 * disarmed the hydric reserve and blacked the colony out. Fixed in
 * `tests/selfplay.governor.ts` (Step084) and pinned by the self-play suite.
 */
const CROWDING_FREE_POPULATION = 10;

export function crowdingCostPerTick(state: GameState): number {
  // Money does not exist in Age 1, so the people's upkeep cannot be charged.
  if (!moneyExists(state)) return 0;
  const above = state.population - CROWDING_FREE_POPULATION;
  if (above <= 0) return 0;
  return Math.floor(above / 5);
}

export function payMaintenance(state: GameState): number {
  const owed = maintenancePerTick(state);
  addMoney(state.resources, -owed); // clamps at 0: partial payment, never negative
  return owed;
}

/**
 * Emergency water bill, projection side (Step079 rule A): what the coming tick
 * will charge, on the same basis as `waterCoveragePercent` — the served count
 * of the water law, never a second estimate of the shortage. Zero below 75 and
 * zero when nobody is thirsty, so the panel can never announce a bill that is
 * not being paid.
 */
export function waterEmergencyCostPerTick(state: GameState): number {
  const served = waterServed(
    state.resources.water,
    waterProductionPerTick(state),
    state.population,
  );
  return waterEmergencyCost(state.waterPressure, state.population - served, state.rules.water);
}

/**
 * The bill itself, in the money phase (Step079 rule B). `unservedThisTick` is
 * the tick's OWN served count (captured before admission, on the gauge's basis),
 * not a re-derivation: a colonist admitted this tick drinks from the next one.
 * addMoney clamps at 0, so an unpayable bill empties the treasury and stops
 * there — no debt, and the simulation keeps running (measured scenario 3).
 */
export function payWaterEmergency(state: GameState, unservedThisTick: number): number {
  const owed = waterEmergencyCost(state.waterPressure, unservedThisTick, state.rules.water);
  addMoney(state.resources, -owed);
  return owed;
}

/** The people's upkeep, on top of the buildings' (Step072). */
export function payCrowding(state: GameState): number {
  const owed = crowdingCostPerTick(state);
  addMoney(state.resources, -owed);
  return owed;
}
