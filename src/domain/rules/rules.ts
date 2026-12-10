/**
 * Les règles d'une partie (Step170) — PUR, sans état, sans import de domaine.
 *
 * Ce module ne contient AUCUNE valeur : il ne décrit que la forme des nombres
 * qu'une difficulté a le droit de déplacer. Les valeurs livrées vivent dans
 * `content/difficulties.ts`, et la simulation les lit sur `state.rules` —
 * jamais sur une constante de module.
 *
 * Pourquoi un objet porté par l'état plutôt qu'un paramètre par fonction :
 * chaque loi reçoit déjà `GameState` (c'est le contrat de `storage.ts`,
 * `satisfaction.ts`, `water.ts`, `population.ts`). Ajouter `rules` à l'état
 * laisse donc toutes les signatures intactes, rend une partie reproductible
 * (une sauvegarde se recharge avec les règles qu'elle a jouées) et donne UN
 * seul point d'entrée à une difficulté future : `resolveRules(id)`.
 *
 * Ce qui n'est PAS une règle, volontairement : les bandes d'affichage (paliers
 * de satisfaction, niveaux de pression), les prix des bâtiments, les jalons des
 * âges. Ce sont du contenu ou de la présentation ; une difficulté ne doit pas
 * pouvoir réécrire ce que le joueur lit.
 */

/** Plafonds de stockage : la réserve de base et ce qu'un entrepôt ajoute. */
interface StorageRules {
  foodBaseCapacity: number;
  waterBaseCapacity: number;
  foodPerWarehouse: number;
  waterPerWarehouse: number;
}

/** La jauge de satisfaction : sa pente, son seuil, son délai de départ. */
export interface SatisfactionRules {
  /** Points perdus par tick quand un besoin manque. */
  decayPerTick: number;
  /** Points gagnés par tick quand tout est servi. */
  recoveryPerTick: number;
  /** Sous ce pourcentage, le village est `precaire`. */
  discontentThreshold: number;
  /** Ticks consécutifs sous le seuil avant qu'un colon s'en aille. */
  departureTicks: number;
}

/** Ce que les besoins demandent, au-delà de la nourriture, de l'eau et du lit. */
interface NeedsRules {
  /** Habitants qu'un parc actif rend confortables (âge 3). */
  comfortPopulationPerPark: number;
}

/** La pression hydrique : pente, seuil de crise, plafond du compteur. */
export interface WaterRules {
  pressureMax: number;
  pressureGainAtBlackout: number;
  pressureRecoveryPerTick: number;
  crisisMaxTicks: number;
}

/** Toutes les règles d'une partie, résolues une fois au démarrage. */
export interface Rules {
  storage: StorageRules;
  satisfaction: SatisfactionRules;
  needs: NeedsRules;
  water: WaterRules;
}
