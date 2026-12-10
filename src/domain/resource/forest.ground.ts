import { cellKey, orthogonalNeighbors } from "@/domain/shared/cells.js";
import type { Deposits } from "@/domain/world/deposits.js";

/**
 * The deposit arithmetic the wood projection needs and the phase does not.
 *
 * `world/deposits.ts` owns the WRITES (extract, regrow, seed); these are the
 * read-only sums over the four orthogonal neighbours, plus the clone the
 * projection walks so it never touches the live board. They live apart from
 * `forest.ts` so the declared projection and its one-tick reads stay readable:
 * the file answers "what is the forest", this one answers "how much is on these
 * cells".
 */

/** Wood on the four cells orthogonal to (x, y). */
export function adjacentWood(deposits: Deposits, x: number, y: number): number {
  let total = 0;
  for (const { x: nx, y: ny } of orthogonalNeighbors(x, y)) {
    total += deposits[cellKey(nx, ny)]?.remaining ?? 0;
  }
  return total;
}

/** Headroom under capacity on the four cells orthogonal to (x, y). */
export function adjacentRoom(deposits: Deposits, x: number, y: number): number {
  let total = 0;
  for (const { x: nx, y: ny } of orthogonalNeighbors(x, y)) {
    const deposit = deposits[cellKey(nx, ny)];
    if (deposit) total += Math.max(0, deposit.capacity - deposit.remaining);
  }
  return total;
}

export function cloneDeposits(deposits: Deposits): Deposits {
  const clone: Deposits = {};
  for (const [key, deposit] of Object.entries(deposits)) clone[key] = { ...deposit };
  return clone;
}

export function remainingOf(deposits: Deposits): number {
  let total = 0;
  for (const deposit of Object.values(deposits)) total += deposit.remaining;
  return total;
}
