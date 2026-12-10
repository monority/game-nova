import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { isAdjacentToCells } from "@/domain/network/network.js";
import { accessCells } from "@/domain/road/road.js";
import { isActive, isFoodPost } from "@/domain/building/building.js";
import { compareCellsWithId } from "@/domain/shared/cells.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";

/**
 * Qui peut travailler, et dans quel ordre (Step170, extrait de `jobs.ts`).
 *
 * Ce module répond à UNE question : « ce poste est-il atteignable, et qui passe
 * devant ? ». Il ne distribue rien — la distribution vit dans `jobs.ts`, qui
 * lit cet ordre. La dépendance ne va que dans un sens, et c'est pour ça que le
 * panneau, l'overlay et la phase d'assignation ne peuvent pas se contredire :
 * ils lisent tous la même fonction.
 */

/** One workplace against a road-cell set the caller gathered once. Exported
 * (Step101) so the scene can mark the workplaces no road reaches with the
 * assignment's own rule instead of re-deriving a second one. */
export function isEligibleWorkplace(building: Building, roadCells: Set<string>): boolean {
  return (
    isActive(building) &&
    BUILDING_DEFINITIONS[building.type].jobCapacity > 0 &&
    isAdjacentToCells(roadCells, building.x, building.y)
  );
}

/**
 * Who gets the workers first (Step070, re-measured by the Phase 0 audit).
 *
 * Placement order used to decide it: a colony whose wells and shops happened to
 * sit on lower cells could leave farms idle next door, and since a staffed farm
 * yields exactly one colonist's food, one unstaffed farm means the granary can
 * never fill. The colony eats first, drinks second.
 *
 * The third class is one bucket ranked by cell, and that is a MEASURED decision,
 * not an oversight: ranking extraction before transformation was tried and
 * rejected on the Phase 0 audit. It bought planks early (3 → 33 by t=400 on the
 * governed line) but capped the run at 60 colonists instead of 86 and left Age 3
 * unreachable, because a camp holding the last worker cannot feed a colony that
 * has no free workers left. Name the cause, do not reorder the bucket: the
 * overview reports an idle workplace as "no-workers", which is the truth a
 * player can act on (build housing, mothball, or wait for a farm tech).
 */
function staffPriority(type: Building["type"]): number {
  // A gathering hut is a food post like a farm (Step152): the colony eats
  // before it builds, and the huts are what the opening eats from.
  if (isFoodPost(type)) return 0;
  if (type === "well") return 1;
  return 2;
}

/**
 * The access network of a village: laid roads plus the Colony Center
 * (Step167-bis). Every surface that asks "does a worker reach this post?" reads
 * THIS set — the assignment, the staffing cause and the overlay — so the center
 * can never count for one and not the other.
 */
export function villageAccessCells(state: GameState): Set<string> {
  const centers = Object.values(state.buildings)
    .filter((building) => building.type === "colonyCenter")
    .map((building) => ({ x: building.x, y: building.y }));
  return accessCells(state.roads, centers);
}

/** Eligible workplaces in staffing order — the ONE home of that order, read by
 *  the assignment, by the ordinary-order probe of the reserve latch and by the
 *  read-only staffing overview — so the surface cannot disagree with the phase. */
export function staffingOrder(state: GameState): Building[] {
  // Gathered once per order, not once per building: the road graph is shared
  // and this order is rebuilt on every tick.
  const roadCells = villageAccessCells(state);
  return Object.values(state.buildings)
    .filter((b) => isEligibleWorkplace(b, roadCells))
    .sort((a, b) => staffPriority(a.type) - staffPriority(b.type) || compareCellsWithId(a, b));
}
