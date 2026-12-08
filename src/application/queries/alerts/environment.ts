import type { GameState } from "@/domain/simulation/state.js";
import {
  ENV_QUALITY_ALERT_THRESHOLD,
  MIN_QUALITY_FOR_ADMISSION,
  admissionGate,
  environmentalQuality,
  pollutionFlows,
  pollutionTicksToAdmissionBlock,
} from "@/domain/environment/environment.js";
import { harvestAllowsAdmission, housingCapacity } from "@/domain/population/population.js";
import { foodProductionPerTick } from "@/domain/production/production.js";
import type { Alert } from "./types.js";

/**
 * Air rules (Step098 split, moved verbatim): the quality itself, the gate it
 * shuts today, and the countdown that closes it tomorrow. Three states, one
 * reading of the quality — the gate below subtracts nothing of its own.
 */

/** The quality band, plus the growth gate it already closed. */
export function environmentAlerts(state: GameState): Alert[] {
  const alerts: Alert[] = [];
  const quality = environmentalQuality(state);
  if (quality < ENV_QUALITY_ALERT_THRESHOLD) {
    alerts.push({
      severity: quality < 25 ? "warning" : "info",
      message: `Environnement : qualité ${quality} · pollution ${Math.round(state.pollution)}`,
    });
  }

  // Growth blocked by air quality (Step053 F1): states the exact gate —
  // quality, admission threshold, pollution — never an instruction. The gate
  // itself is the domain's (Step069 follow-up): the same reading feeds the
  // cockpit's `plan`, which therefore cannot offer unreachable headroom.
  if (
    admissionGate(state).blocked &&
    state.population < housingCapacity(state) &&
    // Step166: the food half of the gate is the domain's predicate, read on the
    // coming tick's harvest (farms + huts + the Center). The alert used to own
    // a copy of it (`food > 0`) and would have stated a rule the population
    // phase no longer applies.
    harvestAllowsAdmission(state, foodProductionPerTick(state))
  ) {
    alerts.push({
      severity: "warning",
      message: `Croissance bloquée : qualité de l'air ${Math.round(quality)} < seuil d'admission ${MIN_QUALITY_FOR_ADMISSION} (pollution ${Math.round(state.pollution)})`,
    });
  }

  // Air closing on a countdown (Step083): the gate above is reported once it
  // is SHUT, but the emission surplus that closes it is a standing fact and the
  // same forecast the cockpit's admission row shows. Without it, mothballing
  // the day-0 park to save 1/tick upkeep is a silent trap — net +2/tick and the
  // gate shuts ~37 ticks later, with no alert until then.
  const blocksIn = pollutionTicksToAdmissionBlock(state);
  if (blocksIn !== null && blocksIn > 0) {
    alerts.push({
      severity: "warning",
      message: `Environnement : l'air ferme l'admission dans ${blocksIn} ticks (net +${pollutionFlows(state).net}/tick)`,
    });
  }
  return alerts;
}
