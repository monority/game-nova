import type { ColonyStats } from "@/application/queries/stats.js";
import type { Alert, ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { panel } from "./kit.js";
import {
  buildHeader,
  buildMaterials,
  buildMoney,
  buildPeople,
  buildSurvival,
} from "./shared/player/facts.js";
import {
  renderAir,
  renderFood,
  renderMaterials,
  renderMoney,
  renderPeople,
  renderWater,
} from "./shared/player/render.js";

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
 * Step162: the builders live in `player/facts.ts`, the renderers in
 * `player/render.ts`. This file assembles them, owns the update signatures and
 * calls one renderer per block — it holds no fact of its own.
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
  const header = buildHeader(element);
  const people = buildPeople(element);
  const survival = buildSurvival(element);
  const materials = buildMaterials(element);
  const money = buildMoney(element, callbacks.onShowCockpit);

  let lastStats: ColonyStats | null = null;
  let forecasts = new Map<SurvivalResource, ResourceForecast>();
  let lastAlertSignature = "";
  let lastStartHint: string | null = null;

  function render(): void {
    const stats = lastStats;
    if (!stats) return;

    header.clock.textContent = `${stats.seasonLabel} · ${stats.seasonTicksLeft} ticks left`;
    renderPeople(stats, people);
    renderFood(stats, forecasts, survival);
    renderWater(stats, forecasts, survival);
    renderAir(stats, survival);
    renderMaterials(stats, materials);
    renderMoney(stats, money);
  }

  function updateStats(stats: ColonyStats): void {
    lastStats = stats;
    render();
  }

  function updateForecast(next: ResourceForecast[]): void {
    forecasts = new Map(next.map((forecast) => [forecast.resource, forecast]));
    render();
  }

  function setAlerts(alerts: Alert[]): void {
    const signature = alerts.map((alert) => `${alert.severity}:${alert.message}`).join("\n");
    if (signature === lastAlertSignature) return;
    lastAlertSignature = signature;
    header.alertsSection.replaceChildren();
    for (const alert of alerts) {
      const line = document.createElement("div");
      line.textContent = alert.message;
      line.className = alert.severity === "warning" ? "nova-alert--warning" : "nova-alert--info";
      header.alertsSection.appendChild(line);
    }
    header.alertsSection.hidden = alerts.length === 0;
  }

  function setStartHint(text: string | null): void {
    if (text === lastStartHint) return;
    lastStartHint = text;
    header.startHint.textContent = text ?? "";
    header.startHint.hidden = text === null;
  }

  return { element, updateStats, updateForecast, setAlerts, setStartHint };
}
