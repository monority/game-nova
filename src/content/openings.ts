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
