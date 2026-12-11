import type { ColonyStats } from "@/application/queries/stats.js";
import type { Alert, ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { panel } from "./kit.js";
import { buildCockpitLink, buildPeople, buildSurvival } from "./shared/player/facts.js";
import { renderPeople, renderSurvival } from "./shared/player/render.js";
import { buildPlayerView } from "./shared/player/view.js";
import { createAlertsBlock, createHintBlock } from "./shared/alerts.js";

/**
 * Player screen: the only numbers a colonist-settler needs, grouped by the
 * questions they answer — when is it, are the people housed and working, can
 * they eat and drink, is the air breathable, what can I build with, is the
 * money rising. Everything else (tool bills, tax split, per-tick emissions,
 * admission countdown) belongs to the cockpit and stays there.
 *
 * The list is exhaustive by construction: this panel only renders the facts
 * written in `player/`, so a new cockpit row can never leak into the player
 * screen.
 *
 * Step162-163: the builders live in `shared/player/facts.ts`, the facts and
 * thresholds in `shared/player/view.ts`, the writers in `shared/player/render.ts`.
 * This file assembles them, owns the update signatures and calls one renderer
 * per block — it holds no fact of its own.
 */

interface PlayerPanel {
  element: HTMLDivElement;
  updateStats(stats: ColonyStats): void;
  updateForecast(forecasts: ResourceForecast[]): void;
  setAlerts(alerts: Alert[]): void;
  setStartHint(text: string | null): void;
}

export function createPlayerPanel(callbacks: { onShowCockpit(): void }): PlayerPanel {
  const { element } = panel("player");
  const alerts = createAlertsBlock(element);
  const hint = createHintBlock(element);
  const people = buildPeople(element);
  const survival = buildSurvival(element);
  buildCockpitLink(element, callbacks.onShowCockpit);

  let lastStats: ColonyStats | null = null;
  let forecasts = new Map<SurvivalResource, ResourceForecast>();

  function render(): void {
    const stats = lastStats;
    if (!stats) return;

    const view = buildPlayerView(stats, forecasts);
    renderPeople(view.people, people);
    renderSurvival(view.survival, survival);
  }

  function updateStats(stats: ColonyStats): void {
    lastStats = stats;
    render();
  }

  function updateForecast(next: ResourceForecast[]): void {
    forecasts = new Map(next.map((forecast) => [forecast.resource, forecast]));
    render();
  }

  return {
    element,
    updateStats,
    updateForecast,
    setAlerts: alerts.setAlerts,
    setStartHint: hint.setStartHint,
  };
}
