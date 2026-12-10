import type { GameState } from "./state.js";
import { updatePopulation } from "@/domain/population/population.js";
import { updateSatisfaction } from "@/domain/population/satisfaction.js";
import { updateWaterReserveLatch } from "@/domain/jobs/jobs.js";
import { collectRevenue } from "@/domain/economy/economy.js";
import { payCrowding, payMaintenance, payWaterEmergency } from "@/domain/economy/economy.bills.js";
import { resolveEvents } from "@/domain/events/events.js";
import { advanceWaterCrisis, updateWaterPressure } from "@/domain/water/water.js";
import { maintainWorkplaces } from "@/domain/building/tools.js";
import { payResidenceUpkeep, writeResidenceLevels } from "@/domain/building/residence.js";

/**
 * The tick's bookkeeping phases, in the order `stepSimulation` applies them
 * (Step171, out of `tick.ts`): what the colony pays before it works, what its
 * people need once the harvest is measured, and the bills that follow.
 *
 * Extraction only — no rule moved. The order IS the rule, so these three
 * functions keep the sequence their comments justify, and `tick.ts` calls them
 * in the same order it used to run the lines.
 */

/** What the production/survival half of the tick measured, for the second half. */
export interface Harvest {
  foodProduced: number;
  foodConsumed: number;
  foodSpoiled: number;
  /** Step173 : bûches prises par le chauffage des maisons. */
  woodBurned: number;
  /** Step176 : bûches déplacées de la pile vers les coffres des maisons. */
  woodDelivered: number;
  woodProduced: number;
  woodConsumed: number;
  planksProduced: number;
  toolsProduced: number;
  fedColonists: number;
  waterServed: number;
  waterNeed: number;
  waterUnserved: number;
  foodWasted: number;
  waterWasted: number;
}

function advanceConstruction(state: GameState): void {
  const ids = Object.keys(state.buildings).sort();
  for (const id of ids) {
    const building = state.buildings[id];
    if (!building || building.status !== "underConstruction") continue;
    building.constructionTicksLeft -= 1;
    if (building.constructionTicksLeft <= 0) {
      building.status = "operational";
      building.constructionTicksLeft = 0;
    }
  }
}

/** Construction, the age's own house levels and the wear bill, in that order. */
export function settleWorkplaces(state: GameState): void {
  advanceConstruction(state);
  // Step167 P2: the houses follow the age. Written before the bills, so the
  // top rung's material bill charges the level this tick just granted.
  writeResidenceLevels(state);
  // Wear bill (D7): settled before any production, so a workplace that cannot
  // pay for its tool is already resting when the phases read it.
  maintainWorkplaces(state);
  // Material upkeep of the top rung (Step112): the same clock, charged AFTER the
  // workplaces — work before comfort. Zero new state, like the bill above.
  payResidenceUpkeep(state);
}

/** The colony's needs and its people, on the harvest the tick just measured. */
export function advanceColony(state: GameState, harvest: Harvest): void {
  // Step167 P3: the satisfaction is measured on the colony that ATE and DRANK
  // this tick, so it runs before admission — an admitted colonist eats next
  // tick and must not dilute this tick's percentage. The disappointment can
  // cost one colonist; the admission below then reads the smaller colony.
  updateSatisfaction(state, harvest.fedColonists, harvest.waterServed);

  // Step169 : l'admission lit la jauge que le tick vient d'écrire, plus la
  // récolte. Un besoin non servi ne retire plus personne ici — la famine
  // instantanée est morte, seule la jauge fait partir un colon.
  updatePopulation(state);
  state.waterPressure = updateWaterPressure(
    state.waterPressure,
    harvest.waterServed,
    harvest.waterNeed,
    state.rules.water,
  );
  // Step169 : le compteur de crise hydrique reste une MESURE (depuis combien de
  // ticks la pression est au maximum) ; il ne retire plus de colon. La soif
  // pèse par la jauge de satisfaction, comme les autres besoins.
  advanceWaterCrisis(state);
  // Step082b: the reserve latch is decided once per tick, on the gauge this
  // tick wrote and on the colony the departures left behind — the assignment
  // below must use this tick's latch, and the order it probes is the one that
  // assignment would apply.
  updateWaterReserveLatch(state);
}

/** The bills the colony pays once the needs are known, and the tick's events. */
export function settleMoney(state: GameState, harvest: Harvest): void {
  collectRevenue(state, harvest.planksProduced);
  payMaintenance(state);
  payWaterEmergency(state, harvest.waterUnserved); // Step079 rule B
  payCrowding(state); // Step072: the people cost more than the buildings
  resolveEvents(state);
}
