import type { GameState } from "@/domain/simulation/state.js";
import type { WaterRules } from "@/domain/rules/rules.js";
import { WATER_PER_SERVED_COLONIST_PER_TICK } from "@/domain/production/production.js";

/**
 * The water law, one home (Step077 §C.1, F12).
 *
 * Wells produce before the colonists drink, so the tick's basis is the stock
 * it has just filled, not the residual left after drinking. An exactly
 * balanced colony ends every tick at 0 water while serving everybody; reading
 * the residual made that state indistinguishable from a shortage and froze
 * growth for good.
 *
 * Both the growth gate and every displayed figure read these functions — a
 * second expression of either one is how the two views drifted apart.
 */

/** Colonists actually served this tick: min(stock + production, need). */
export function waterServed(
  stock: number,
  productionPerTick: number,
  population: number,
): number {
  const available = stock + productionPerTick;
  return Math.min(
    Math.floor(available / WATER_PER_SERVED_COLONIST_PER_TICK),
    population,
  );
}

/** Presentation balance B = production − need. Ignores the stock by design. */
export function waterBalancePerTick(
  productionPerTick: number,
  population: number,
): number {
  return productionPerTick - population * WATER_PER_SERVED_COLONIST_PER_TICK;
}

/** Coverage 0–1. No need means nothing is missing. */
export function waterCoverage(served: number, need: number): number {
  return need === 0 ? 1 : served / need;
}

/** A shortage is severe below 75 % — integer test, so 75 % exactly is `light`. */
export function isSevereShortage(served: number, need: number): boolean {
  return need > 0 && 4 * served < 3 * need;
}

type WaterState = "balanced" | "light" | "severe";

/** §3.1: an empty stock with full service is `balanced`, not a shortage. */
export function waterState(served: number, need: number): WaterState {
  if (need === 0 || served >= need) return "balanced";
  return isSevereShortage(served, need) ? "severe" : "light";
}

export const WATER_PRESSURE_MAX = 100;
/**
 * Pressure points added per tick at a total blackout (coverage 0). Calibrated
 * against the tick's own integers: the §D2 proportional law has no usable
 * resolution near the boundary (k = 2 gives 0.0155 point/tick at 64/86, i.e.
 * 6 451 ticks to saturation — 54 minutes at 1×), so the gauge adds whole
 * points and never less than one while the shortage is severe.
 */
// Step170 : références de la difficulté `standard` ; la loi reçoit les siennes
// en paramètre (`WaterRules`), donc aucune de ces deux valeurs n'est lue ici.
export const WATER_PRESSURE_GAIN_AT_BLACKOUT = 4;
/** Recovery: 1 point/tick once coverage is back to 100 % (§5, q = 1). */
export const WATER_PRESSURE_RECOVERY_PER_TICK = 1;

/** Points this tick, when the shortage is severe: proportional, floor of 1. */
export function waterPressureGain(
  served: number,
  need: number,
  rules: WaterRules,
): number {
  if (!isSevereShortage(served, need)) return 0;
  const severity = (3 * need - 4 * served) / (3 * need); // (0, 1]
  return Math.max(1, Math.round(rules.pressureGainAtBlackout * severity));
}

/**
 * §4–§5: rises while severe, holds during a light deficit, falls only when
 * coverage is fully restored. Bounded to [0, 100], integer.
 */
export function updateWaterPressure(
  current: number,
  served: number,
  need: number,
  rules: WaterRules,
): number {
  const held = Math.min(rules.pressureMax, Math.max(0, Math.round(current)));
  const state = waterState(served, need);
  if (state === "balanced") {
    return Math.max(0, held - rules.pressureRecoveryPerTick);
  }
  if (state === "light") return held;
  return Math.min(rules.pressureMax, held + waterPressureGain(served, need, rules));
}

/**
 * Step079 rule A: the gauge starts BILLING in the "grave" band. The number is
 * shared with the band function below so the band and the bill can never drift.
 *
 * Step170 : c'est la valeur de la difficulté `standard` (75 % de 100). La loi
 * lit désormais la FRACTION du plafond de la partie (`isGravePressure`), donc
 * une difficulté qui raccourcit la mèche garde des bandes atteignables. La
 * constante reste pour les tests et pour la migration v20, qui décrit un temps
 * où le plafond était toujours 100.
 */
export const WATER_PRESSURE_GRAVE_THRESHOLD = 75;
/**
 * Ceiling of the consecutive-critical counter.
 *
 * Step169 (propriétaire, 2026-12-09) : la soif ne retire plus de colon — la
 * pression reste un indicateur, et c'est la jauge de satisfaction qui pèse. Le
 * compteur survit comme MESURE (depuis combien de ticks la pression est au
 * maximum), il ne déclenche plus rien ; le plafond reste la borne que le
 * chargement d'une sauvegarde valide.
 */
export const WATER_CRISIS_MAX_TICKS = 10;

/**
 * Avance le compteur de crise hydrique d'un tick, sans conséquence sur la
 * population (Step169). Une couverture revenue le remet à zéro : la mesure est
 * celle de la crise EN COURS, pas d'une horloge globale.
 */
export function advanceWaterCrisis(state: GameState): void {
  const rules = state.rules.water;
  state.waterCrisisTicks =
    state.waterPressure >= rules.pressureMax
      ? Math.min(rules.crisisMaxTicks, state.waterCrisisTicks + 1)
      : 0;
}

/**
 * La bande grave, en fraction du plafond de la partie (Step170) : 75 % de
 * `pressureMax`, testé en entiers pour que 75 % exactement facture. Le calcul
 * est ici, une fois, et la facture comme les emplois le lisent.
 */
export function isGravePressure(pressure: number, rules: WaterRules): boolean {
  return 4 * pressure >= 3 * rules.pressureMax;
}

/**
 * Emergency water bill (Step079 rule A): one coin per colonist the tick could
 * not serve, from the grave band up. Zero below the threshold and zero when
 * nobody is thirsty — the bill states a shortage, it does not tax the gauge.
 *
 * The amount is bounded by the population, so it can cancel the tax income but
 * never exceed it: the treasury stops at zero (addMoney), no debt is created.
 */
export function waterEmergencyCost(
  pressure: number,
  unserved: number,
  rules: WaterRules,
): number {
  if (!isGravePressure(pressure, rules)) return 0;
  return Math.max(0, Math.trunc(unserved));
}

export type WaterPressureLevel =
  | "normal"
  | "tension"
  | "crisis"
  | "grave"
  | "critical";

/**
 * §6: gauge bands, deliberately not the coverage bands.
 *
 * Step170 : les bandes sont des FRACTIONS du plafond (100 / 75 / 50 / 25 %),
 * pas des nombres absolus. Sur la difficulté livrée les coupures sont donc
 * exactement celles d'avant ; sur une difficulté à plafond plus bas, la bande
 * grave et la bande critique restent atteignables au lieu d'être du décor.
 * Tests en entiers : 4p ≥ 3M (grave), 2p ≥ M (crise), 4p ≥ M (tension).
 */
export function waterPressureLevel(pressure: number, rules: WaterRules): WaterPressureLevel {
  if (pressure >= rules.pressureMax) return "critical";
  if (isGravePressure(pressure, rules)) return "grave";
  if (2 * pressure >= rules.pressureMax) return "crisis";
  if (4 * pressure >= rules.pressureMax) return "tension";
  return "normal";
}
