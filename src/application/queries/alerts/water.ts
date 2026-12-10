import type { GameState } from "@/domain/simulation/state.js";
import { waterEmergencyCostPerTick } from "@/domain/economy/economy.bills.js";
import { waterProductionPerTick } from "@/domain/production/production.js";
import { waterPressureLevel, waterServed } from "@/domain/water/water.js";
import { waterCapacity } from "@/domain/storage/storage.js";
import type { ResourceForecast, SurvivalResource } from "../analysis.js";
import type { Alert } from "./types.js";
import { pressureLevelLabel } from "@/content/water.js";

/**
 * Water rules (Step098 split, moved verbatim). Three different questions,
 * three different bases: who is served (the tick's own served count), what the
 * gauge is doing (its band, never a second reading of the coverage), and
 * whether the cistern is wasting production at its ceiling.
 */

type Summaries = Record<SurvivalResource, ResourceForecast>;

/**
 * Served count, not the residual stock: the tick drinks from stock +
 * production, so a granary rest of 22 with a production of 24 serves all 24
 * colonists. Comparing the post-consumption stock reported a shortage in every
 * colony whose reserve sat below its population (Step063: measured on the
 * age-3 line, 12 wells, water 22/80, pop 24, full service).
 */
export function waterServedAlert(state: GameState): Alert | null {
  const served = waterServed(
    state.resources.water,
    waterProductionPerTick(state),
    state.population,
  );
  if (state.population > 0 && served < state.population) {
    return {
      severity: "warning",
      message: `Eau : ${served}/${state.population} colons servis`,
    };
  }
  return null;
}

/**
 * Hydric pressure (Step078 §6): the gauge only speaks from "tension" up — an
 * announcement every tick would train the player to ignore it. The level is a
 * band of the gauge, never a second reading of the coverage.
 *
 * Step079: the gauge also states WHAT it costs. A consequence is printed only
 * while it is really happening (a bill with nobody thirsty is not a bill), and
 * the departure cadence is quoted only at the maximum — the numbers come from
 * the same helpers the tick and the panel use, so the copy cannot overstate.
 */
export function waterPressureAlert(state: GameState): Alert | null {
  const level = waterPressureLevel(state.waterPressure, state.rules.water);
  if (level === "normal") return null;
  const bill = waterEmergencyCostPerTick(state);
  const clauses: string[] = [];
  if (bill > 0) clauses.push(`eau d'urgence -${bill}/tick`);
  if (level === "critical") {
    // Step169 : la soif ne retire plus de colon. La ligne dit ce qui se passe
    // vraiment — la satisfaction baisse tant que l'eau manque — et depuis
    // combien de ticks la pression est au maximum (le compteur est une mesure).
    clauses.push(
      `satisfaction en baisse · pression maximale depuis ${String(state.waterCrisisTicks)}/${String(state.rules.water.crisisMaxTicks)} ticks`,
    );
  }
  return {
    severity: level === "tension" ? "info" : "warning",
    message: `Pression d'eau : ${state.waterPressure}/100 · ${pressureLevelLabel(level)}${clauses.length > 0 ? " · " + clauses.join(" · ") : ""}`,
  };
}

/** The cistern at its ceiling: production above the balance is not stored. */
export function waterStorageAlert(state: GameState, summaries: Summaries): Alert | null {
  const cap = waterCapacity(state);
  if (summaries.water.balancePerTick > 0 && state.resources.water >= cap) {
    return {
      severity: "info",
      message: `Citerne pleine (${Math.floor(state.resources.water)}/${cap}) · +${summaries.water.balancePerTick}/tick non stocké`,
    };
  }
  return null;
}
