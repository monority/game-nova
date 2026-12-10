import type { GameState } from "@/domain/simulation/state.js";
import { isActive } from "@/domain/building/building.js";
import {
  environmentalQuality,
  MIN_QUALITY_FOR_ADMISSION,
} from "@/domain/environment/environment.js";
import { housingOf } from "@/domain/building/residence.js";

/**
 * Housing capacity = what the active operational houses sleep (Step104: a
 * house holds one colonist at level 1, two at level 2, three at level 3, so the
 * residence ladder is the growth path rather than a footprint count).
 */
export function housingCapacity(state: GameState): number {
  let capacity = 0;
  for (const building of Object.values(state.buildings)) {
    if (!isActive(building)) continue;
    capacity += housingOf(building);
  }
  return capacity;
}

/**
 * Population phase (Step055, reworked Step169) : ADMISSION SEULEMENT.
 *
 * Step169 (propriétaire, 2026-12-09) : « les habitants n'ont pas besoin d'être
 * nourris directement ni avec l'eau ». La famine instantanée
 * (`STARVATION_LOSS_PER_TICK`, un colon par tick sans nourriture) est morte :
 * elle rendait un départ à 0/0/0 impossible — cinq colons et zéro nourriture,
 * c'était cinq morts en cinq secondes. Un besoin non servi ne tue plus ; il
 * fait baisser la jauge (`satisfaction.ts`), et seule une bande `precaire`
 * tenue 90 ticks fait partir quelqu'un.
 *
 * L'admission, elle, lit la même jauge : on ne fait pas venir des gens dans un
 * village malheureux. Trois conditions, dans cet ordre :
 *   1. un lit libre (la croissance est bornée par les maisons) ;
 *   2. une satisfaction au-dessus du seuil de mécontentement (Step169 : remplace
 *      « récolte ≥ population + 1 » de Step166 — la récolte n'est plus le juge,
 *      la jauge l'est) ;
 *   3. un air respirable, sauf pour repeupler un village vide (l'exemption de
 *      démarrage, inchangée depuis Step014).
 *
 * Un colon admis mange au tick suivant : la jauge de ce tick a été écrite avant
 * cette phase, sur la colonie qui a réellement mangé.
 */
function canAdmit(state: GameState): boolean {
  return (
    state.population < housingCapacity(state) &&
    state.satisfaction >= state.rules.satisfaction.discontentThreshold &&
    (state.population === 0 || environmentalQuality(state) >= MIN_QUALITY_FOR_ADMISSION)
  );
}

/** Admits at most one colonist. Returns whether one arrived. */
export function updatePopulation(state: GameState): boolean {
  if (!canAdmit(state)) return false;
  state.population += 1;
  return true;
}
