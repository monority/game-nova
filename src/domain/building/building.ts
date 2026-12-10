import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { RESIDENCE_STARTING_LEVEL } from "@/content/residence.js";

/** The anchor every colony is born around; never player-placed or removed. */
export const COLONY_CENTER_ID = "colony-center";

export type BuildingStatus = "underConstruction" | "operational";

export interface Building {
  id: string;
  type: BuildingType;
  x: number;
  y: number;
  status: BuildingStatus;
  /** Ticks remaining until operational (only meaningful while under construction). */
  constructionTicksLeft: number;
  /** Written by the assignJobs phase; read by production next tick. */
  staffed: boolean;
  /**
   * Mothball state (Step009, user decision D1): inactive buildings pay no
   * maintenance, produce nothing, house no one, employ no one and earn no
   * commerce. Reactivation takes effect at the next simulation tick.
   */
  active: boolean;
  /**
   * Residence level (Step104): 1 for every house as built, 2 and 3 bought with
   * stone and then tools. Meaningless for other types, which stay at 1. Older
   * saves carry no field and load as level 1.
   */
  level: number;
  /**
   * Bûches dans le coffre de la maison (Step176). Le feu de la maison ne prend
   * QUE là (`domain/building/heating.ts`) : le bois resté dans la pile de la
   * colonie ne chauffe personne. Vide sur les autres types, qui n'ont pas de
   * foyer — et zéro sur une sauvegarde antérieure, donc une vieille partie se
   * recharge en maisons froides plutôt qu'en erreur.
   */
  wood: number;
}

/**
 * The buildings that put food in the granary (Step153): a farm, and since
 * Step152 the gathering hut. One home, because the surfaces that ask — the
 * staffing order, the food overlay, the food drill-down — were each comparing
 * the type by hand, and adding the hut left one of them saying "no producing
 * building" while five huts fed the colony.
 *
 * Not included: the Colony Center's trickle (it is not a food POST — nobody is
 * posted to it) and the workshop's commerce. This is the player's answer to
 * "who feeds us", not the arithmetic of the food phase.
 */
export function isFoodPost(type: BuildingType): boolean {
  return type === "farm" || type === "gatheringHut";
}

/** Operational AND active: the filter every production/economy phase uses. */
export function isActive(building: Building): boolean {
  return building.status === "operational" && building.active;
}

/**
 * Active AND staffed — what a production phase means by "this post works"
 * (Step153). The pair was written out by hand in five phases (farms, wells,
 * workshops, twice in the tool bill); one home keeps a new post from being
 * added to four of them and forgotten in the fifth, which is the shape of the
 * bug `isFoodPost` was made for.
 *
 * Resting for want of a tool is deliberately NOT part of it: a post that is
 * resting is still staffed, and the callers that care say `!isRestingForTools`.
 */
export function isWorking(building: Building): boolean {
  return isActive(building) && building.staffed;
}

/** Count operational + active buildings of one type (mothball removes them). */
export function countActiveOfType(
  buildings: Record<string, Building>,
  type: BuildingType,
  where?: (building: Building) => boolean,
): number {
  let count = 0;
  for (const building of Object.values(buildings)) {
    if (building.type !== type) continue;
    if (!isActive(building)) continue;
    if (where && !where(building)) continue;
    count += 1;
  }
  return count;
}

export function createBuilding(id: string, type: BuildingType, x: number, y: number): Building {
  const definition = BUILDING_DEFINITIONS[type];
  return {
    id,
    type,
    x,
    y,
    status: definition.constructionTicks > 0 ? "underConstruction" : "operational",
    constructionTicksLeft: definition.constructionTicks,
    staffed: false,
    active: true,
    level: RESIDENCE_STARTING_LEVEL,
    wood: 0,
  };
}
