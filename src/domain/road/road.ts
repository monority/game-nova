import { cellKey, parseCellKey } from "@/domain/shared/cells.js";
/** Roads persist as cell lists; 5 money per cell (validated contract). */

export interface Road {
  id: string;
  /** Canonical sorted cell keys. */
  cells: string[];
}

export function createRoad(id: string, cells: string[]): Road {
  return { id, cells: [...cells].sort(compare) };
}

export function allRoadCells(roads: Record<string, Road>): Set<string> {
  const occupied = new Set<string>();
  for (const road of Object.values(roads)) {
    for (const key of road.cells) occupied.add(key);
  }
  return occupied;
}

/**
 * The cells a worker may walk on to reach a post: the laid paths PLUS the
 * Colony Center itself (Step167-bis, owner 2026-12-08 : « le centre devrait
 * être un peu lié aux maisons et tout »).
 *
 * The Center is the village's first node: its own cell AND the eight cells of
 * its square count as access. A post placed around the Center — up to the
 * second ring — therefore works without the player having to buy and draw a
 * road first. That is what makes the opening readable: put the huts, the well
 * and the farm around the square, and they work. Laid roads still extend the
 * network beyond it, and roads remain the only way to reach a far post.
 */
export function accessCells(
  roads: Record<string, Road>,
  centers: Iterable<{ x: number; y: number }>,
): Set<string> {
  const cells = allRoadCells(roads);
  for (const center of centers) {
    cells.add(cellKey(center.x, center.y));
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        cells.add(cellKey(center.x + dx, center.y + dy));
      }
    }
  }
  return cells;
}

function compare(a: string, b: string): number {
  const pa = parseCellKey(a);
  const pb = parseCellKey(b);
  return pa.y - pb.y || pa.x - pb.x;
}
