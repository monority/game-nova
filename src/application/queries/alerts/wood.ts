import type { GameState } from "@/domain/simulation/state.js";
import { getForestOverview } from "../forest.js";
import type { Alert } from "./types.js";

/**
 * Wood (2026-11-21, Step098 split): the forest was the one system with no alert
 * and no overview, and two of its states are invisible without one — a staffed
 * camp whose deposit is gone (a worker producing nothing) and a ground budget
 * that is running down. The first is a WARNING because it is happening now; the
 * second is INFORMATION, by the same rule the storage line follows: a colony
 * with a camp and no park is a reachable, recoverable state, and turning it red
 * would read as a fault the player cannot clear.
 */
export function woodAlerts(state: GameState): Alert[] {
  const forest = getForestOverview(state);
  const alerts: Alert[] = [];
  if (forest.starvedCamps > 0) {
    alerts.push({
      severity: "warning",
      message: `Wood: ${forest.starvedCamps} camp(s) with no deposit in reach`,
    });
  }
  if (forest.cuttingStopsInTicks !== null) {
    alerts.push({
      severity: "info",
      // The horizon is the CUT, not the ground (see `cuttingStopsInTicks`): a
      // camp can starve beside timber it cannot reach, and that countdown is the
      // only notice the player gets before the warning.
      message: `Wood: ${forest.netPerTick}/tick · ${forest.remaining} in the ground · ${forest.cuttingStopsInTicks} ticks of cutting left`,
    });
  }
  return alerts;
}
