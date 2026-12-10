import type { GameState } from "@/domain/simulation/state.js";
import { commercePerTick, maintenancePerTick, taxesPerTick } from "@/domain/economy/economy.js";
import { crowdingCostPerTick } from "@/domain/economy/economy.bills.js";
import type { Alert } from "./types.js";

/**
 * The standing budget, stated before it bites (Step073): crowding made a big
 * colony able to spend more than it earns, so the alert no longer waits for the
 * treasury to reach 0. It reads the STANDING money model — taxes, the trade
 * floor of connected workshops, upkeep, the people — and deliberately not the
 * plank throughput bonus: that is a per-tick flow, measured as 0 at rest (pop
 * 24 read "commerce 12" one moment and "commerce 0" the next on the same
 * colony), and a countdown built on it would promise a collapse that never
 * comes. No countdown is quoted for the same reason: the line states the
 * standing deficit, and the treasury's own fall is the judge.
 */
export function moneyAlert(state: GameState): Alert | null {
  const people = crowdingCostPerTick(state);
  const standing =
    taxesPerTick(state) + commercePerTick(state) - maintenancePerTick(state) - people;
  if (standing >= 0) return null;
  const share = people > 0 ? ` (people -${people})` : "";
  if (state.resources.money === 0) {
    // the shared economy functions keep this honest with the simulation (Step028)
    return {
      severity: "warning",
      message: `Trésorerie : gelée à 0 · net ${standing}/tick${share}`,
    };
  }
  return {
    severity: "info",
    message: `Budget : net ${standing}/tick${share} avant commerce`,
  };
}
