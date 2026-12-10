import type { GameState } from "@/domain/simulation/state.js";
import type { Deposits } from "@/domain/world/deposits.js";
import { cloneDeposits, remainingOf } from "./forest.ground.js";

/**
 * The wood countdown: how long until the CAMPS stop cutting.
 *
 * The player's horizon is when the camps stop, never when the total stock reads
 * zero: a camp runs dry beside a pile it cannot reach, and the ground then
 * settles with timber still in it (measured: 12 units left at (4,4) while the
 * (18,6) camp starved). Treating that fixed point as "sustainable" silenced the
 * countdown and let the warning arrive with no notice at all.
 *
 * A ground can also settle above zero: one park against one camp leaves exactly
 * the last unit in place every tick (extract 1, regrow 1). That fixed point is a
 * sustainable forest, not a countdown, so the walk stops when the stock stops
 * moving instead of running to the iteration cap.
 *
 * The walk itself is delegated: `extractInto` and `regrowInto` are the tick's
 * own order applied to a clone, so this file owns the stopping rule and nothing
 * else.
 */
export function walkUntilCampsStop(
  state: GameState,
  netPerTick: number,
  extractInto: (deposits: Deposits) => number,
  regrowInto: (deposits: Deposits) => number,
): number | null {
  if (netPerTick >= 0) return null;
  const walk = cloneDeposits(state.woodDeposits);
  let ticks = 0;
  let previous = remainingOf(walk);
  let stops: number | null = null;
  while (previous > 0 && ticks < 10000) {
    const taken = extractInto(walk);
    regrowInto(walk);
    if (taken === 0) {
      stops = ticks;
      break;
    }
    ticks += 1;
    const now = remainingOf(walk);
    if (now >= previous) break;
    previous = now;
  }
  if (stops === null && previous === 0) stops = ticks;
  return stops;
}
