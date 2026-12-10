import { cellKey, orthogonalNeighbors } from "@/domain/shared/cells.js";
import { isBlocked, type World } from "@/domain/world/world.js";
import type { Deposits, DepositSeed } from "@/domain/world/deposits.js";

/**
 * Where a band's foraging grounds go (Step152).
 *
 * The Stone Age opens on food it can gather, so the board must carry ground
 * patches — and the shape matters, because a gathering hut only reaches an
 * ADJACENT cell. Three rules, each one paid for by a measured failure:
 *
 *  1. **A plot is three cells** — the ground, the hut and the path its worker
 *     needs. They are reserved together, or the settlement grows over the hut
 *     cell and the band ships with no food post at all.
 *  2. **One ground, one hut.** Measured: two huts sharing a patch emptied it
 *     while another went untouched, and the opening produced 7/tick instead of
 *     11 with two thirds of the larder still on the board.
 *  3. **Grounds are never adjacent**, so a plot can always be laid out.
 *
 * Deterministic: Chebyshev rings around the hearth, row-major inside a ring.
 * Pure — the caller applies the seeds to its deposits and its world config.
 */

export interface ForagePlot {
  /** The ground cell (a finite food deposit). */
  x: number;
  y: number;
  /** The hut cell reserved next to it. */
  hutX: number;
  hutY: number;
  /** The road cell reserved next to the hut. */
  roadX: number;
  roadY: number;
}

export interface ForagingRequest {
  world: World;
  anchor: { x: number; y: number };
  /** Cells already taken (buildings) — never part of a plot. */
  occupied: ReadonlySet<string>;
  /** Every deposit map on the board: a plot never covers one. */
  deposits: readonly Deposits[];
  /** How many plots the opening asks for. */
  count: number;
  /** Food a full ground cell holds. */
  amount: number;
}

/**
 * The plot a ground cell may carry, or null when the shape is impossible.
 *
 * Rule 2, both directions: no hut already stands next to this ground, and the
 * new hut must not reach another ground. Rule 1: the path too, or the hut is
 * never staffed (staffing needs a road).
 */
function plotAt(
  x: number,
  y: number,
  free: (x: number, y: number) => boolean,
  groundCells: ReadonlySet<string>,
  hutCells: ReadonlySet<string>,
): ForagePlot | null {
  const around = (cx: number, cy: number): Array<{ x: number; y: number }> =>
    orthogonalNeighbors(cx, cy);
  if (around(x, y).some((cell) => hutCells.has(cellKey(cell.x, cell.y)))) return null;
  const hut = around(x, y).find(
    (cell) =>
      free(cell.x, cell.y) &&
      !around(cell.x, cell.y).some((near) => groundCells.has(cellKey(near.x, near.y))),
  );
  if (!hut) return null;
  const road = around(hut.x, hut.y).find(
    (cell) => free(cell.x, cell.y) && !(cell.x === x && cell.y === y),
  );
  if (!road) return null;
  return { x, y, hutX: hut.x, hutY: hut.y, roadX: road.x, roadY: road.y };
}

export function planForagingGrounds(request: ForagingRequest): {
  plots: ForagePlot[];
  /** The ground seeds, ready for `addDepositSeeds`. */
  seeds: DepositSeed[];
} {
  const { world, anchor, occupied, deposits, count, amount } = request;
  const plots: ForagePlot[] = [];
  const reserved = new Set<string>();
  const groundCells = new Set<string>();
  const hutCells = new Set<string>();

  const inBounds = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < world.width && y < world.height;

  const free = (x: number, y: number): boolean => {
    if (!inBounds(x, y)) return false;
    const key = cellKey(x, y);
    if (reserved.has(key) || occupied.has(key) || isBlocked(world, x, y)) return false;
    return !deposits.some((map) => map[key] !== undefined);
  };

  const limit = Math.max(world.width, world.height);
  for (let ring = 2; ring < limit && plots.length < count; ring++) {
    for (let y = anchor.y - ring; y <= anchor.y + ring && plots.length < count; y++) {
      for (let x = anchor.x - ring; x <= anchor.x + ring && plots.length < count; x++) {
        if (Math.max(Math.abs(x - anchor.x), Math.abs(y - anchor.y)) !== ring) continue;
        if (!free(x, y)) continue;
        // Rule 3: patches are never adjacent, so each keeps room for a hut.
        if (plots.some((plot) => Math.max(Math.abs(plot.x - x), Math.abs(plot.y - y)) < 2)) {
          continue;
        }
        const plot = plotAt(x, y, free, groundCells, hutCells);
        if (!plot) continue;

        reserved.add(cellKey(plot.x, plot.y));
        reserved.add(cellKey(plot.hutX, plot.hutY));
        reserved.add(cellKey(plot.roadX, plot.roadY));
        groundCells.add(cellKey(plot.x, plot.y));
        hutCells.add(cellKey(plot.hutX, plot.hutY));
        plots.push(plot);
      }
    }
  }

  return { plots, seeds: plots.map((plot) => ({ x: plot.x, y: plot.y, amount })) };
}
