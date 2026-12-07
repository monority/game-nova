import type { GameState } from "@/domain/simulation/state.js";
import { foodCapacity } from "@/domain/storage/storage.js";
import { foodSpoilageRate } from "@/domain/storage/spoilage.js";
import type { ResourceForecast, SurvivalResource } from "../analysis.js";
import type { Alert } from "./types.js";

/**
 * Food rules (Step098 split, moved verbatim). The stream never warns about a
 * healthy granary — conservation and the storage cap mean a colony can live at
 * its ceiling — so the two storage lines are INFORMATION by construction.
 */

type Summaries = Record<SurvivalResource, ResourceForecast>;

/**
 * The countdown, not the balance (Step067, tightened Step069): with
 * conservation a colony whose harvest matches its need still drains its
 * granary (measured: pop 19 with 19/tick empties in 46 ticks at a zero
 * balance), so the alert follows the law the tick applies. `netPerTick` is
 * that projection's own delta and the countdown walks the same law.
 */
export function foodCountdownAlert(state: GameState, summaries: Summaries): Alert | null {
  if (summaries.food.ticksRemaining !== null && summaries.food.stock > 0) {
    const ticks = summaries.food.ticksRemaining ?? 0;
    return {
      severity: "warning",
      message: `Nourriture : ${summaries.food.netPerTick}/tick · ${Math.floor(summaries.food.stock)} → ${ticks} ticks`,
    };
  }
  if (state.population > 0 && state.resources.food === 0) {
    return {
      severity: "warning",
      message: `Nourriture : stock 0 · ${state.population} colons non nourris (−1/tick)`,
    };
  }
  return null;
}

/**
 * Storage pressure (Step031, severity Step066): stock pinned at capacity while
 * the balance stays positive means production is not stored each tick. This is
 * INFORMATION, not a warning: since the market removal (Step065) nothing sinks
 * a surplus, so a full granary is a reachable steady state of a colony that is
 * otherwise fine — and every warning turns the cockpit verdict `critical`,
 * which read as a fault the player could only clear by demolishing farms
 * (2026-11-12 audit, F2). States the state only — the fix (warehouse / fewer
 * producers) is the player's call.
 *
 * Step067: the per-tick quantities of this loss (conservation vs storage cap)
 * live in the stats panel, which measures them; the alert only states that the
 * granary is at its cap. "not stored" was dropped because conservation frees
 * headroom every tick — production is partly replaced, not destroyed.
 */
export function foodStorageAlert(state: GameState, summaries: Summaries): Alert | null {
  const cap = foodCapacity(state);
  if (summaries.food.balancePerTick > 0 && state.resources.food >= cap) {
    return {
      severity: "info",
      message: `Grenier plein (${Math.floor(state.resources.food)}/${cap})`,
    };
  }
  return null;
}

/**
 * Why the granary shrinks (Step101, owner request 2026-11-24; audit F8): the
 * panel showed `spoiled/tick` and never said what was doing the spoiling, so
 * the loss read as a bug rather than as the price of keeping a stock. This line
 * names the cause in the fiction (damp and rodents) and repeats the rate the
 * tick applies, which is the only lever the player can currently reason about.
 *
 * INFORMATION, never a warning: a colony living at its ceiling is healthy and
 * warning here would turn the cockpit verdict `critical` (same reason as the
 * storage line below). Silent while the law is not running — an empty colony
 * (Step101) or a stock too small to spoil a whole unit this tick.
 */
export function foodSpoilageAlert(state: GameState, summaries: Summaries): Alert | null {
  const spoiled = summaries.food.spoilagePerTick;
  if (spoiled <= 0) return null;
  // The rate of the tick that is actually spoiling (Step153): quoting the 3%
  // base in winter was the alert telling the player the opposite of the law.
  const rate = Math.round(foodSpoilageRate(state.tick + 1) * 100);
  return {
    severity: "info",
    message: `Grenier : ${spoiled}/tick se gâte (humidité, rongeurs · ${rate}% du stock)`,
  };
}

/**
 * A target the granary cannot hold is a capacity limit, not a production
 * deficit (Step069): saying "production" here would sell the player a farm
 * that only fills the cap faster. Information, never a warning.
 */
export function foodReserveAlert(summaries: Summaries): Alert | null {
  const reserve = summaries.food.reserve;
  if (reserve && reserve.capacityShort) {
    return {
      severity: "info",
      message: `Réserve de nourriture : cible ${reserve.target} > capacité ${reserve.capacity}`,
    };
  }
  return null;
}
