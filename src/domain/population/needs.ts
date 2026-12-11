/**
 * La loi des besoins (Step169) — PURE, sans état, sans import de domaine.
 *
 * Un seul endroit décide ce qu'un colon a obtenu ce tick, et ce que la jauge de
 * satisfaction doit viser. Deux lecteurs : `satisfaction.ts` (la jauge qui
 * glisse) et `population.ts` (l'admission). Aucun des deux ne recompte : une
 * seconde formule serait une seconde loi.
 *
 * Les besoins s'ouvrent avec l'âge, comme avant ce lot :
 * - âge 1 : mangé, bu, un lit ;
 * - âge 2 : + un air respirable (un seul seuil global, celui de l'admission) ;
 * - âge 3 : + le confort, un parc actif pour dix habitants.
 *
 * Ce module ne connaît ni `GameState` ni les bâtiments : il reçoit des nombres.
 * C'est ce qui le rend testable seul et impossible à faire diverger d'un
 * lecteur à l'autre.
 */

/** Sous ce pourcentage, le village est `precaire` : c'est la bande de départ. */
export const DISCONTENT_THRESHOLD = 50;

/**
 * Habitants qu'un parc actif rend confortables (âge 3). Valeur de référence de
 * la difficulté `standard` (Step170) : la loi lit `inputs.comfortPopulationPerPark`,
 * que l'appelant tire de `state.rules.needs`.
 */
export const COMFORT_POPULATION_PER_PARK = 10;

/** L'âge qui ajoute le besoin d'air, puis celui du confort. */
export const AIR_NEED_AGE = 2;
const COMFORT_NEED_AGE = 3;

/** Ce que le tick a réellement mesuré, et ce que le village possède. */
export interface NeedInputs {
  /** Bouches présentes ce tick (avant admission). */
  population: number;
  /** Colons que la récolte a réellement nourris ce tick. */
  fed: number;
  /** Colons que l'eau a réellement servis ce tick. */
  served: number;
  /** Couchages des maisons actives. */
  beds: number;
  /** Parcs actifs (comptés seulement à partir de l'âge du confort). */
  parks: number;
  /** L'air est-il respirable ? (seuil global, lu à partir de l'âge de l'air) */
  airOk: boolean;
  /** Âge courant : il ouvre les besoins, il ne les ferme jamais. */
  age: number;
  /**
   * Bouches qu'un parc rend confortables (Step170). Le module reste pur : il
   * reçoit la règle au lieu d'importer `state.rules`.
   */
  comfortPopulationPerPark: number;
  /**
   * Part des maisons chauffées (Step176), ou `null` quand la saison ne demande
   * pas de feu. Une maison chaude AJOUTE de la satisfaction ; une maison froide
   * n'en retire jamais.
   */
  warmth: number | null;
  /** Points que vaut une colonie entièrement chauffée (Step176, contenu). */
  warmthBonus: number;
}

/** Part d'un besoin couvert ce tick, bornée à 1 (un surplus ne compense rien). */
function share(provided: number, population: number): number {
  if (population === 0) return 1;
  return Math.min(1, provided / population);
}

/**
 * Les parts des besoins ouverts par l'âge, une par besoin.
 *
 * Step169 révisé (mesuré le 2026-12-09) : la cible était le MINIMUM des parts.
 * Un besoin manquant mettait donc la colonie à 0 % — mesuré à l'âge 3, avec le
 * grenier plein et la citerne pleine : dix parcs pour 97 bouches, la part de
 * confort tombait à zéro, la jauge visait 0 %, et un colon s'en allait tous les
 * 90 ticks, indéfiniment. Ce n'est pas « descendre lentement », c'est sauter.
 *
 * La cible est donc la MOYENNE des parts : un besoin non servi coûte sa part
 * (un tiers à l'âge 1, un quart à l'âge 2, un cinquième à l'âge 3) au lieu de
 * tout. La jauge descend, le joueur a le temps de voir et de corriger — c'est
 * le modèle city builder demandé, et c'est ce qui rend le départ à 0/0/0 franc.
 */
function needShares(inputs: NeedInputs): number[] {
  const { population, fed, served, beds, parks, airOk, age, comfortPopulationPerPark } = inputs;
  const shares = [
    share(fed, population),
    share(served, population),
    share(beds, population),
  ];
  if (age >= AIR_NEED_AGE) shares.push(airOk ? 1 : 0);
  if (age >= COMFORT_NEED_AGE) {
    shares.push(share(comfortPopulationPerPark * parks, population));
  }
  return shares;
}

/**
 * La cible de la jauge : la moyenne des parts servies, en pourcentage.
 *
 * Un village vide vise 100 % : il n'y a personne à mécontenter, et c'est la
 * porte de population — pas cette barre — qui empêche un village vide de
 * paraître prospère.
 */
export function satisfactionTarget(inputs: NeedInputs): number {
  if (inputs.population === 0) return 100;
  const shares = needShares(inputs);
  const total = shares.reduce((sum, value) => sum + value, 0);
  const base = (100 * total) / shares.length;
  // Step176 : la chaleur est un BONUS additif et borné, pas un cinquième
  // besoin. Un besoin de plus aurait DILUÉ la moyenne (une maison froide
  // aurait fait baisser la cible de 20 points), c'est-à-dire une punition
  // déguisée — exactement ce que Step173 avait mesuré et refusé. Ici, hors
  // hiver (`warmth` null) la cible ne bouge pas d'un point.
  const warmth = inputs.warmth === null ? 0 : Math.min(1, Math.max(0, inputs.warmth));
  const bonus = Math.max(0, inputs.warmthBonus) * warmth;
  return Math.min(100, Math.round(base + bonus));
}
