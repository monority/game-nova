import type { Alert } from "@/application/queries/analysis.js";
import { alertsAnnouncement, alertsClearedAnnouncement } from "./copy/announcements.js";

/**
 * Alerts, for the screen reader (Step163, out of `ui.ts`): the visible alert
 * block is the player's feed; this is the polite announcement that fires when
 * the alert KINDS change, never on a number that moves every tick.
 */

/**
 * Stable alert identity for announcements: severity + message prefix up to the
 * first digit — numbers (stocks, ratios) change every tick and must not
 * re-trigger the live region.
 */
function alertKind(message: string): string {
  const prefix = message.match(/^[^0-9]*/)?.[0] ?? message;
  return prefix.replace(/[\s:(·]+$/, "").toLowerCase();
}

export function createAlertAnnouncer(root: HTMLElement): (alerts: Alert[]) => void {
  const region = document.createElement("div");
  region.className = "nova-sr-only";
  region.dataset.announcer = "alerts";
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  root.appendChild(region);

  let lastKinds = "";
  return (alerts: Alert[]): void => {
    const kinds = alerts.map((alert) => `${alert.severity}:${alertKind(alert.message)}`).join("|");
    if (kinds === lastKinds) return;
    const hadAlerts = lastKinds !== "";
    lastKinds = kinds;
    region.textContent =
      alerts.length > 0
        ? alertsAnnouncement(alerts.map((alert) => alert.message))
        : hadAlerts
          ? alertsClearedAnnouncement()
          : "";
  };
}
