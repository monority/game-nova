/**
 * The shipped day-0 settlement (Step021; park Step083; stone-age timber
 * Step151; gathering Step152) — CONTENT, not behaviour.
 *
 * A small FUNCTIONING colony of 10 inhabitants, granted free: placement costs
 * are not charged. Counts follow the rate math — 10 mouths need 10 food and 10
 * water per tick, producers yield 2. Residences need no roads; every workplace
 * gets an adjacent road cell. All buildings start operational, and staffing
 * assigns on the first tick per the normal timing contract.
 *
 * The colony ships no farm: five gathering huts stand on five foraging grounds
 * (2 food/tick each, plus the Center's trickle = 11 against 10 mouths), so the
 * opening is fed by the land it stands on and the farm is something the player
 * buys. Same posts, same hands; only the SOURCE changed, and it runs out.
 *
 * Starter timber: Age 1 pays in wood, so the old two free workshops and 12
 * planks are a bundle of felled logs instead — 12 wood is four light buildings
 * (three each), enough for the first house or camp without handing the player a
 * finished industry.
 *
 * One statement, two readers: `domain/simulation/state.ts` composes the colony
 * from it, and `domain/storage/storage.ts` derives its base capacities from the
 * same stocks, so the two can no longer drift.
 */
export const D2_OPENING = {
  population: 10,
  residences: 10,
  wells: 5,
  parks: 1,
  food: 60,
  water: 40,
  wood: 12,
  planks: 0,
} as const;

/**
 * The village start (Step167) — the board begins EMPTY and the player places
 * the colony.
 *
 * Five colonists are offered, so the first houses have someone to shelter;
 * nothing else stands. The kit is measured, not chosen: at five mouths with no
 * producer a colonist is lost at t22 on 120 food and t29 on 180, and 40 water
 * empties the cistern before t20 (the water wall comes first). 30 wood pays the
 * first loop with a margin — two houses (6), two huts (4), two wells (10) = 20 —
 * and leaves room for a farm and a camp.
 */
// Step167-bis (propriétaire, 2026-12-08) : le kit de 180/80 tenait 36 ticks à
// cinq bouches, soit 18 secondes à 1× — le joueur n'avait pas le temps de lire
// sa première maison, et c'est ce qu'il a joué (« je suis déjà en galère »).
// Le stock de départ est maintenant une réserve de découverte : 60 bois paient
// tout le premier quart d'heure (deux maisons, deux huttes, un puits, une
// ferme, un parc = 22) et 1 200 nourriture / 800 eau laissent ~240 ticks sans
// producteur, c'est-à-dire le temps de placer et de comprendre.
export const START_KIT = {
  population: 5,
  food: 1200,
  water: 800,
  wood: 60,
  planks: 0,
} as const;
