import type { GameState } from "@/domain/simulation/state.js";
import { currentSeason } from "@/domain/season/season.js";
import { isActive } from "./building.js";

/**
 * Le chauffage au bois (Step173) — une loi pure, une seule question : combien
 * de bûches la saison demande, et combien la pile en a donné.
 *
 * Step173 (propriétaire, 2026-12-10) : « le bois peut être utilisé pour chauffer
 * les habitations en hiver. En été, la consommation de bois est moindre car il
 * n'y a pas besoin de chauffer. » Le taux est donc une donnée de SAISON
 * (`content/seasons.ts`), pas une condition recopiée : ce module ne connaît que
 * « des maisons actives × le taux de la saison courante ».
 *
 * Trois choix, et leurs raisons :
 *
 * 1. **Par maison active, jamais par habitant.** Une maison se chauffe, pas une
 *    bouche : à 52 habitants logés dans 13 maisons, le coût d'hiver est 13/tick,
 *    soit l'ordre de la coupe (~10/tick). Facturé par tête, le même hiver
 *    coûterait 52/tick, quatre fois la production — une punition, pas un plan.
 * 2. **Aucune punition, aucune mort, aucun départ.** Le feu ne fait que
 *    consommer du bois : s'il en manque, il en prend moins et c'est tout. La
 *    conséquence est ÉCONOMIQUE — le bois brûlé n'est pas du bois de
 *    construction ni de planche — et non une jauge qui punirait deux fois.
 *    Mesuré : brancher la chaleur sur la satisfaction de Step169 changeait
 *    cinq gardes de posture et retardait l'âge 3, pour un hiver qui reste de
 *    toute façon un coût en bois. La jauge ne la lit donc pas.
 * 3. **Rien à sauvegarder.** La loi lit la saison et écrit la pile ; aucun
 *    champ nouveau dans `GameState`, donc aucune migration.
 *
 * L'arrondi est BAS (`floor`) et les taux livrés (0,25 et 1) sont exacts en
 * binaire : la demande ne dépend d'aucune tolérance flottante, et une colonie
 * de trois maisons ne brûle simplement rien hors hiver.
 */

/** Ce que le feu a demandé, pris et couvert ce tick. */
export interface HeatingBurn {
  /** Maisons actives qui demandent un feu. */
  houses: number;
  /** Bûches que la saison réclame, en unités entières. */
  demand: number;
  /** Bûches réellement prises à la pile. */
  burned: number;
  /**
   * Part de la demande couverte — une INFORMATION pour l'écran et les bancs
   * (maisons chauffées / maisons qui demandent), jamais lue par la jauge.
   * `null` quand la saison ne demande aucun feu.
   */
  warmth: number | null;
}

/** Les maisons qui comptent : opérationnelles et non mises au repos, la même
 *  règle que les lits qu'elles offrent. */
function activeHouses(state: GameState): number {
  let houses = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.type === "residence" && isActive(building)) houses += 1;
  }
  return houses;
}

/**
 * Part de la pile que le feu ne prend JAMAIS : l'autre moitié reste au chantier
 * et aux planches.
 *
 * Step175 (mesuré le 2026-12-10) : la règle précédente — une réserve de 3 bois
 * PAR MAISON, donc 42 bois pour 14 maisons — rendait le chauffage VACANT. Sur
 * les deux lignes de référence (D2 et village, 400 ticks), la colonie vit avec
 * 1 à 6 bois : elle était sous la réserve à **90 ticks d'hiver sur 90**, et le
 * feu n'a pas brûlé une seule bûche. Un coût qu'un joueur pauvre ne paie jamais
 * et qu'un joueur riche paie est à la fois invisible et régressif.
 *
 * La borne est donc une PART, pas un prix : le feu prend au plus la moitié de ce
 * qu'il y a. Elle s'allume à toute richesse (une pile de 6 bois donne 1 bûche),
 * elle ne peut jamais vider le chantier (la moitié reste), et elle ne dépend
 * d'aucun prix de bâtiment qu'un rééquilibrage déplacerait.
 */
export const HEATING_MAX_STOCK_SHARE = 0.5;

/** Rounding down is the rule, named once: a partial log is not a log. */
function demandOf(houses: number, rate: number): number {
  return Math.floor(houses * rate);
}

/** La facture de la saison courante, en bûches par tick. */
export function heatingDemand(state: GameState): number {
  return demandOf(activeHouses(state), currentSeason(state).heatingWoodPerHousePerTick);
}

/**
 * Prélève le bois du chauffage et rend ce qui a été couvert.
 *
 * Appelée par la phase de récolte APRÈS la coupe et AVANT les ateliers : le feu
 * passe avant l'industrie, comme la survie passe avant le commerce. Une colonie
 * qui n'a pas de quoi chauffer garde donc ses planches pour plus tard… mais elle
 * a froid, et la jauge le dit. Aucun état nouveau : la fonction lit la saison et
 * écrit la pile, rien d'autre — pas de champ à sauvegarder, donc aucune
 * migration.
 */
export function burnHeatingWood(state: GameState): HeatingBurn {
  const houses = activeHouses(state);
  const demand = demandOf(houses, currentSeason(state).heatingWoodPerHousePerTick);
  if (demand === 0) return { houses, demand: 0, burned: 0, warmth: null };
  // The stock is a whole number by construction (deposits are); floor keeps a
  // hand-edited save from taking a fraction of a log. Only HALF the pile can
  // burn (`HEATING_MAX_STOCK_SHARE`): the other half stays to the chain.
  const available = Math.max(0, Math.floor(state.resources.wood));
  const burnable = Math.floor(available * HEATING_MAX_STOCK_SHARE);
  const burned = Math.min(demand, burnable);
  state.resources.wood -= burned;
  return { houses, demand, burned, warmth: burned / demand };
}
