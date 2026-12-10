import type { ColonyStats } from "@/application/queries/stats.js";
import type { Alert, ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { panel, sectionHeader } from "./kit.js";
import { capRowFor, cockpitRows, writeCockpitStats } from "./shared/cockpitRows.js";
import { createForecastBlock } from "./shared/forecastBlock.js";
import { createAlertsBlock, createHintBlock } from "./shared/alerts.js";
import { TOOLS_TITLE, VIEW_MODE_COPY } from "./copy/cockpit.js";

/**
 * Stats + forecast + alerts panel: the single left column, and only its
 * assembly (Step153 P6): the row table and its writes live in
 * `shared/cockpitRows.ts`, the forecast list in `shared/forecastBlock.ts`,
 * the workforce sentences in `copy/workforce.ts`. What is left here is the
 * shell — where each block sits, and the order refreshStats walks them.
 *
 * Tier2: built once, updated in place — updateStats writes only changed
 * text on persistent rows (no rebuild); forecast rows are persistent
 * <button>s keyed by resource; alerts rewrite only when their content
 * changes. refreshStats still calls updateStats → updateForecast →
 * setAlerts (order contract: rows, then forecast, then alerts).
 */

interface StatsPanel {
  element: HTMLDivElement;
  updateStats(stats: ColonyStats): void;
  updateForecast(forecasts: ResourceForecast[]): void;
  setAlerts(alerts: Alert[]): void;
  /** Durable first-move note for the empty opening (null hides it). */
  setStartHint(text: string | null): void;
}

/**
 * The view switch sits above everything, including the alerts: a player who
 * cannot find it is stuck in a cockpit they did not choose.
 */
function mountViewButton(element: HTMLElement, onShowPlayerView: () => void): void {
  const playerButton = document.createElement("button");
  playerButton.type = "button";
  playerButton.className = "nova-btn nova-mode-btn";
  playerButton.dataset.action = "view-player";
  playerButton.textContent = VIEW_MODE_COPY.playerLabel;
  playerButton.title = VIEW_MODE_COPY.playerTitle;
  playerButton.addEventListener("click", () => onShowPlayerView());
  element.appendChild(playerButton);
}

export function createStatsPanel(callbacks: {
  onForecastRowClick(resource: SurvivalResource): void;
  onShowPlayerView(): void;
}): StatsPanel {
  const { element } = panel("stats");
  mountViewButton(element, callbacks.onShowPlayerView);

  // Alerts come FIRST (D7, 2026-11-21): the panel scrolls at 60vh and the block
  // sat after every row, so the tool-bill warning was in the DOM and below the
  // fold — measured in the browser, it was reachable only by scrolling. A
  // warning that needs a scroll is not a warning; the rows read under it.
  const alerts = createAlertsBlock(element);
  const hint = createHintBlock(element);

  const statRows = cockpitRows();

  // Step119: where the tools go, on the row that holds the stock. The panel
  // cannot afford another permanent line (the audit measured `#stats` asking
  // 719 px for 404-500 px at 1024x640), so the law is stated where a player
  // already looks — and it says the one thing the numbers do not: nothing is
  // set aside, so a build can eat the bill.
  statRows.tools.element.title = TOOLS_TITLE;

  for (const row of Object.values(statRows)) {
    element.appendChild(row.element);
  }

  const forecastSection = document.createElement("div");
  forecastSection.dataset.section = "forecast";
  forecastSection.appendChild(sectionHeader("Forecast", true));
  element.appendChild(forecastSection);

  const forecast = createForecastBlock({
    section: forecastSection,
    onRowClick: callbacks.onForecastRowClick,
    capRowOf: (resource) =>
      resource === "food" || resource === "water" ? capRowFor(statRows, resource) : null,
  });

  function updateStats(stats: ColonyStats): void {
    writeCockpitStats(statRows, stats);
  }

  return {
    element,
    updateStats,
    updateForecast: forecast.update,
    setAlerts: alerts.setAlerts,
    setStartHint: hint.setStartHint,
  };
}
