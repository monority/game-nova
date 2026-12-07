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
      return `Sécheresse : puits à moitié rendement · ${event.ticksLeft} ticks restants`;
    case "tradeClosure":
      return `Routes commerciales fermées : plancher d'atelier divisé par deux · ${event.ticksLeft} ticks restants`;
    case "bountifulHarvest":
      return `Récolte abondante : grenier +40 nourriture · ${event.ticksLeft} ticks restants`;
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
