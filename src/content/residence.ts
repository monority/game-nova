/**
 * The residence ladder — content, not rules (docs/CODE-STRUCTURE.md §6).
 *
 * Step167 P2, owner decision D4: a house sleeps four, five, then six
 * colonists — one rung per age. The level is NO LONGER BOUGHT: the village
 * grows and its houses grow with it (`writeResidenceLevels`, tick phase). The
 * price of a bed is therefore always one house, 3 wood, exactly as the owner
 * asked ("maisons à 4 lits", "payées en bois").
 *
 * The old ladder sold 1 → 2 → 3 slots for stone and tools, which only made
 * sense while a house held one colonist: an upgrade priced above a new house
 * is a trap dressed as progress. With four slots at the first rung, housing is
 * no longer the constraint — food and water are — and the age sets the rest.
 */

interface ResidenceLevelDefinition {
  level: number;
  /** Colonists this house sleeps at that level. */
  housing: number;
}

export const RESIDENCE_LEVELS: readonly ResidenceLevelDefinition[] = [
  { level: 1, housing: 4 },
  { level: 2, housing: 5 },
  { level: 3, housing: 6 },
];

/** The level a house is built at, and the last one it can reach. */
export const RESIDENCE_STARTING_LEVEL = 1;

export function maxResidenceLevel(): number {
  return RESIDENCE_LEVELS.length;
}

/** The definition for a level, or undefined when the level does not exist. */
export function residenceLevelDefinition(
  level: number,
): ResidenceLevelDefinition | undefined {
  return RESIDENCE_LEVELS.find((definition) => definition.level === level);
}
