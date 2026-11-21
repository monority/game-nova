import type { ActiveEvent } from "@/domain/events/events.js";
import type { GameState } from "@/domain/simulation/state.js";
import type { Alert, AlertSeverity } from "./types.js";

/**
 * Active controlled events (Step047): states with their remaining duration,
 * never instructions (design rule §7). They come FIRST in the stream because
 * they are happening now and will end by themselves.
 */

/** Event alert copy (Step047, P1'/P2 wording Step049): effect + remaining span. */
function eventAlertLine(event: ActiveEvent): string {
  switch (event.kind) {
    case "drought":
      return `Drought: wells at half output · ${event.ticksLeft} ticks left`;
    case "tradeClosure":
      return `Trade routes closed: workshop floor halved · ${event.ticksLeft} ticks left`;
    case "bountifulHarvest":
      return `Bountiful harvest: granary +40 food · ${event.ticksLeft} ticks left`;
  }
}

function eventAlertSeverity(kind: ActiveEvent["kind"]): AlertSeverity {
  return kind === "bountifulHarvest" ? "info" : "warning";
}

export function eventAlerts(state: GameState): Alert[] {
  return state.events.map((event) => ({
    severity: eventAlertSeverity(event.kind),
    message: eventAlertLine(event),
  }));
}
