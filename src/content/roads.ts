/**
 * Road pricing — content, not rules (docs/CODE-STRUCTURE.md §6).
 *
 * Age 1 lays trampled paths for nothing: money does not exist before Age 2
 * (owner, 2026-12-04). Age 2 lays them for nothing too (owner, 2026-12-05 :
 * « les routes seront dispo plus tard pour améliorer la vitesse mais en âge
 * simple ce n'est pas nécessaire ») : la route de base est un CHEMIN, pas un
 * ouvrage, et elle est de toute façon obligatoire pour staffer un atelier — la
 * facturer à l'âge où la colonie arrive sans un sou la privait de tout moyen
 * de construire. Ce qui s'achète plus tard, c'est la route qui améliore la
 * vitesse (pavés, `cobbledRoads`), pas le sentier.
 */
export const ROAD_MONEY_COST_PER_CELL = 5;

/** L'âge à partir duquel une cellule de route se paie. */
const ROAD_PRICE_START_AGE = 3;

export function roadMoneyCostPerCell(state: { age: number }): number {
  return state.age >= ROAD_PRICE_START_AGE ? ROAD_MONEY_COST_PER_CELL : 0;
}
