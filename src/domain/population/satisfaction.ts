import type { GameState } from "@/domain/simulation/state.js";
import { isActive } from "@/domain/building/building.js";
import {
  environmentalQuality,
  MIN_QUALITY_FOR_ADMISSION,
} from "@/domain/environment/environment.js";
import { housingCapacity } from "./population.js";
import { heatingWarmth } from "@/domain/building/heating.js";
import { HEATING_SATISFACTION_BONUS } from "@/content/heating.js";
import {
  COMFORT_POPULATION_PER_PARK,
  DISCONTENT_THRESHOLD,
  satisfactionTarget,
  type NeedInputs,
} from "./needs.js";

/**
 * Satisfaction (Step167 P3, reworked Step169) : la jauge que le joueur lit, et
 * la seule juge des besoins.
 *
 * Step169 (propriétaire, 2026-12-09) : « les habitants n'ont pas besoin d'être
 * nourris directement ni avec l'eau » — un besoin non servi ne tue plus. La
 * jauge DESCEND vers la part réellement servie, remonte quand elle revient, et
 * seule une bande `precaire` tenue assez longtemps fait partir un colon.
 *
 * Pourquoi une jauge qui glisse et non un ratio instantané : un ratio saute de
 * 0 à 100 d'un tick à l'autre, donc il ne se lit pas ; une jauge qui descend de
 * deux points par tick laisse au joueur le temps de voir venir, de comprendre
 * quel besoin manque, et de le corriger. C'est le modèle d'un city builder, et
 * c'est ce qui rend un départ à 0/0/0 jouable.
 *
 * La loi des besoins elle-même (qui est servi, et quelle cible) vit dans
 * `needs.ts` : ce module ne fait que la faire glisser et en tirer les départs.
 */

/**
 * Points perdus par tick quand un besoin manque (la négligence fait mal).
 *
 * Step170 : valeur de référence de la difficulté `standard` ; la loi lit
 * `state.rules.satisfaction.decayPerTick`, jamais cette constante.
 */
export const SATISFACTION_DECAY_PER_TICK = 2;
/**
 * Points gagnés par tick quand tout est servi (le soin répare, plus lentement).
 * Même statut que ci-dessus : référence de `standard`, lue sur `state.rules`.
 */
export const SATISFACTION_RECOVERY_PER_TICK = 1;
/**
 * Ticks consécutifs sous le seuil avant qu'un colon s'en aille.
 *
 * 240 était calibré pour une jauge qui SAUTAIT à 0 : il fallait quatre minutes
 * pour que le joueur ait le temps de réagir. Une jauge qui glisse se lit dans sa
 * descente, donc 90 ticks (1 min 30) suffisent — et un départ qui n'arrive
 * jamais n'apprend rien.
 */
export const DISCONTENT_DEPARTURE_TICKS = 90;

/** The named bands under the percentage, worst first. */
export type SatisfactionPalier = "precaire" | "fragile" | "correct" | "prospere";

/**
 * Le plancher de la bande `fragile` EST le seuil de mécontentement de la
 * partie (Step170) : une difficulté qui relève le seuil relève la bande, sinon
 * le joueur lirait « fragile » — une colonie qui va bien — pendant que
 * l'admission et les départs disent le contraire.
 *
 * Les deux planchers du haut (70, 85) restent de la présentation : ils ne
 * gouvernent aucune loi.
 */
export function satisfactionPalier(percent: number, threshold: number): SatisfactionPalier {
  if (percent >= 85) return "prospere";
  if (percent >= 70) return "correct";
  if (percent >= threshold) return "fragile";
  return "precaire";
}

/** Active parks: finished and operational, the same test the air phase applies. */
function activeParks(state: GameState): number {
  let parks = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type === "park" && isActive(building)) parks += 1;
  }
  return parks;
}

/**
 * Ce que le tick a mesuré, mis à la forme que `needs.ts` attend. Une seule
 * lecture de l'état : les lits, les parcs et l'air ne sont comptés qu'ici.
 */
function needInputs(state: GameState, fed: number, served: number): NeedInputs {
  return {
    population: state.population,
    fed,
    served,
    beds: housingCapacity(state),
    parks: activeParks(state),
    airOk: environmentalQuality(state) >= MIN_QUALITY_FOR_ADMISSION,
    age: state.age,
    comfortPopulationPerPark: state.rules.needs.comfortPopulationPerPark,
    // Step176 : la chaleur est lue sur les coffres, jamais re-dérivée ici.
    warmth: heatingWarmth(state),
    warmthBonus: HEATING_SATISFACTION_BONUS,
  };
}

/**
 * La cible de la jauge pour ce tick (0–100). Exportée parce que l'état initial
 * et les tests la lisent : c'est la même loi que celle qui fait glisser la
 * jauge, jamais une seconde formule.
 */
export function satisfactionPercent(state: GameState, fed: number, served: number): number {
  return satisfactionTarget(needInputs(state, fed, served));
}

/**
 * Le pas de satisfaction du tick : fait glisser la jauge vers sa cible, écrit la
 * bande courante et son ancienneté, puis applique AU PLUS UN départ.
 * Retourne le nombre de colons partis (0 ou 1).
 *
 * Le compteur de mécontentement avance seulement tant que le village est en
 * bande `precaire` et se remet à zéro dès qu'il en sort : une crise interrompue
 * repart pour 90 ticks pleins, elle ne reprend pas sur l'horloge globale. Un
 * départ le remet à zéro aussi — le colon parti est la réponse à la crise.
 */
export function updateSatisfaction(state: GameState, fed: number, served: number): number {
  const rules = state.rules.satisfaction;
  const previousPalier = satisfactionPalier(state.satisfaction, rules.discontentThreshold);
  const target = satisfactionPercent(state, fed, served);
  state.satisfaction =
    target < state.satisfaction
      ? Math.max(target, state.satisfaction - rules.decayPerTick)
      : Math.min(target, state.satisfaction + rules.recoveryPerTick);
  const palier = satisfactionPalier(state.satisfaction, rules.discontentThreshold);
  // A band that is REACHED starts at 1: the tick that arrives in it is the
  // first tick held, so the age doors can ask "held N ticks" without an
  // off-by-one. Only a change restarts the count.
  state.satisfactionPalierTicks =
    palier === previousPalier ? state.satisfactionPalierTicks + 1 : 1;

  if (state.satisfaction >= rules.discontentThreshold) {
    state.mecontentementTicks = 0;
    return 0;
  }
  state.mecontentementTicks = Math.min(
    rules.departureTicks,
    state.mecontentementTicks + 1,
  );
  if (state.mecontentementTicks < rules.departureTicks || state.population === 0) {
    return 0;
  }
  state.population -= 1;
  state.mecontentementTicks = 0;
  return 1;
}

/**
 * Ticks until the announced departure, or null when nobody is unhappy — the
 * panel's countdown is the simulation's own counter, never a second estimate.
 */
export function ticksUntilDiscontentDeparture(state: GameState): number | null {
  const rules = state.rules.satisfaction;
  if (state.satisfaction >= rules.discontentThreshold) return null;
  return Math.max(0, rules.departureTicks - state.mecontentementTicks);
}

/** Re-exported so a reader of the gauge does not have to know `needs.ts`. */
export { COMFORT_POPULATION_PER_PARK, DISCONTENT_THRESHOLD };
