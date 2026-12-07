/**
 * Player-facing wording for a refused command (Step163: moved out of
 * `app/refusals.ts`, which now only re-exports it).
 *
 * The domain answers `{ ok: false, reason }` with a stable code — `occupied`,
 * `insufficientPlanks`, `milestonesIncomplete`. That code is machine
 * vocabulary: it is what tests assert and what logs keep. Printing it verbatim
 * in the status bar ("Cannot place: insufficientPlanks") tells the player
 * nothing, and it is the one moment they need the reason most (MVP criterion
 * 8: inspect the cause of a shortage).
 *
 * So the UI owns one table, and every refusal goes through it. The wording is
 * a statement of fact, never an instruction (design rule §7): the game says
 * what is missing, not what to click.
 *
 * A new reason code must be added here: `tests/refusals.test.ts` scans the
 * domain for `reason: "…"` literals and fails when one has no line, so a code
 * cannot reach the player as a raw identifier.
 */
const REFUSAL_LINES: Record<string, string> = {
  // Placement (src/domain/building/placement.ts)
  unknownBuildingType: "ce bâtiment n'existe pas",
  outOfBounds: "hors de la carte",
  blockedCell: "ce terrain ne se construit pas",
  occupied: "cette case est déjà prise",
  depositBlocked: "un gisement occupe cette case",
  colonyCenterExists: "le Centre de colonie ne se reconstruit pas",
  ageLocked: "ce bâtiment demande un âge plus avancé",
  insufficientMoney: "pas assez d'argent",
  insufficientWater: "pas assez d'eau",
  // Age 1 currency (2026-12-04): a house, a farm, a well, a road of timber.
  insufficientWood: "pas assez de bois",
  insufficientPlanks: "pas assez de planches",
  insufficientStone: "pas assez de pierre",
  insufficientTools: "pas assez d'outils",
  // Residence upgrades (src/domain/building/residence.ts, Step104)
  notAResidence: "seule une maison se monte",
  alreadyMaxLevel: "cette maison est déjà à son niveau maximal",
  ageTooLow: "cette montée demande un âge plus avancé",
  // Roads
  emptyPath: "le tracé de route est vide",
  unknownRoadCell: "il n'y a pas de route sur cette case",
  // Removal
  unknownBuilding: "il n'existe pas de tel bâtiment",
  anchorProtected: "le Centre de colonie ne se retire pas",
  // Technology and progression
  unknownTech: "cette technologie n'existe pas",
  techNotAvailable: "cette technologie n'est pas disponible",
  techRequiresLaterAge: "cette technologie demande un âge plus avancé",
  alreadyResearched: "déjà recherchée",
  milestonesIncomplete: "les jalons de cet âge ne sont pas encore tenus",
  maxAgeReached: "c'est le dernier âge du jeu",
};

/** True when the code has player-facing wording (used by the coverage test). */
export function hasRefusalLine(code: string): boolean {
  return Object.hasOwn(REFUSAL_LINES, code);
}

/**
 * The sentence for a refusal code. An unknown code keeps its identifier in
 * parentheses rather than being swallowed: the test above should have caught
 * it, and if it ships anyway the player can still report what they saw.
 */
export function refusalLine(code: string): string {
  return REFUSAL_LINES[code] ?? `refusé (${code})`;
}
