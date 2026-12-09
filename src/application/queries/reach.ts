import { cellKey } from "@/domain/shared/cells.js";

/**
 * What a post can still take from the cells it works (Step168).
 *
 * The hover, the inspector and the phase all answer the same question — how
 * many grounds are in reach, and how much is left on them — and each used to
 * carry its own copy of the loop (four of them: hut and camp, pointer and
 * inspector). One pure function, so a new post type gets the reading for free
 * and no surface can count a different set of cells than the one it draws.
 *
 * `cells` is the reach itself, never recomputed here: the caller passes the
 * same list it shows on the board.
 */
export function reachSummary(
  deposits: Record<string, { remaining: number } | undefined>,
  cells: ReadonlyArray<{ x: number; y: number }>,
): { grounds: number; units: number } {
  let grounds = 0;
  let units = 0;
  for (const cell of cells) {
    const deposit = deposits[cellKey(cell.x, cell.y)];
    if (!deposit || deposit.remaining <= 0) continue;
    grounds += 1;
    units += deposit.remaining;
  }
  return { grounds, units };
}
