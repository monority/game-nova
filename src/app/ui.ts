import type { BuildingType } from "@/content/buildings.js";
import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceContributors, ResourceForecast, Alert, SurvivalResource } from "@/application/queries/analysis.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { createStatsPanel } from "@/app/ui/statsPanel.js";
import { createPlayerPanel } from "@/app/ui/playerPanel.js";
import { initialViewMode, persistViewMode, type ViewMode } from "@/app/ui/viewMode.js";
import { createControlsPanel, type ScenarioId } from "@/app/ui/controlsPanel.js";
import { createInspectionPanel, type InspectionInfo, type RemoveBuildingInfo, type RemoveRoadInfo } from "@/app/ui/inspectionPanel.js";
import { createProgressionPanel, type ProgressionInfo } from "@/app/ui/progressionPanel.js";
import { createObjectivePanel, type ObjectiveInfo } from "@/app/ui/objectivePanel.js";

/**
 * DOM UI (presentation only): displays derived state, collects player
 * intent, dispatches commands. No simulation rules live here.
 *
 * Step029 split: panels live in ./ui/ (stats, controls, inspection,
 * progression); this module is the thin orchestrator that assembles
 * them, owns the status line and the hover tooltip, and exposes the
 * stable Ui facade used by the app entry (main.ts).
 */

export type { InspectionInfo, RemoveBuildingInfo, RemoveRoadInfo, ScenarioId };

export interface Ui {
  root: HTMLDivElement;
  updateStats(stats: ColonyStats): void;
  updateObjective(info: ObjectiveInfo): void;
  updateProgression(info: ProgressionInfo): void;
  updateForecast(forecasts: ResourceForecast[]): void;
  setAlerts(alerts: Alert[]): void;
  /** Durable first-move note for the empty opening (null hides it). */
  setStartHint(text: string | null): void;
  /** Writes the status line; `announce` (default true) mirrors into the
   * polite live region — hover validation passes false to avoid spam. */
  setStatus(message: string, announce?: boolean): void;
  showTooltip(text: string | null, clientX?: number, clientY?: number): void;
  showDrillDown(info: ResourceContributors | null): void;
  showInspection(info: InspectionInfo): void;
  activeBuildType(): BuildingType | null;
  roadMode(): boolean;
  setAvailableBuildings(types: BuildingType[]): void;
  /** Buildings that exist in the palette but are locked behind a later age. */
  setAgeLocked(types: BuildingType[]): void;
  /** Current age: the palette's material prices follow it (Age 2 = planks). */
  setAge(age: number): void;
  /** Reconciles the events toggle/frequency labels with game state (Step047). */
  setEventsConfig(enabled: boolean, frequency: string): void;
  /** Clears the build selection after a successful placement (Step053 F8). */
  clearBuildSelection(): void;
  /** Marks the opening the running game was started from. */
  setScenario(id: ScenarioId): void;
  /** Player screen (default) or full cockpit; remembered across visits. */
  setViewMode(mode: ViewMode): void;
  viewMode(): ViewMode;
}

export interface UiCallbacks {
  onBuildTypeSelected(type: BuildingType | null): void;
  onSpeedChanged(ticksPerSecond: number, id: string): void;
  onSave(): void;
  onLoad(): void;
  onResetSave(): void;
  onScenarioSelected(id: ScenarioId): void;
  onRemoveBuilding(id: string): void;
  onRemoveRoadCell(cell: string): void;
  onSetBuildingActive(id: string, active: boolean): void;
  /** Step104: buy the next residence level from the inspection panel. */
  onUpgradeResidence(id: string): void;
  onOverlayChanged(mode: OverlayMode): void;
  onEventsToggled(): void;
  onEventsFrequencyCycled(): void;
  onForecastRowClick(resource: SurvivalResource): void;
  onResearchTech(techId: string): void;
  onAdvanceAge(): void;
}

export function createUi(container: HTMLElement, callbacks: UiCallbacks): Ui {
  const root = document.createElement("div");
  root.id = "ui";
  container.appendChild(root);

  /** Set below, once both panels exist (they call it from their own button). */
  let applyView: ((mode: ViewMode) => void) | null = null;
  const stats = createStatsPanel({
    onForecastRowClick: callbacks.onForecastRowClick,
    onShowPlayerView: () => applyView?.("player"),
  });
  const player = createPlayerPanel({ onShowCockpit: () => applyView?.("full") });
  const controls = createControlsPanel({
    onBuildTypeSelected: callbacks.onBuildTypeSelected,
    onSpeedChanged: callbacks.onSpeedChanged,
    onSave: callbacks.onSave,
    onLoad: callbacks.onLoad,
    onResetSave: callbacks.onResetSave,
    onScenarioSelected: callbacks.onScenarioSelected,
    onOverlayChanged: callbacks.onOverlayChanged,
    onEventsToggled: callbacks.onEventsToggled,
    onEventsFrequencyCycled: callbacks.onEventsFrequencyCycled,
  });
  const inspection = createInspectionPanel({
    onRemoveBuilding: callbacks.onRemoveBuilding,
    onRemoveRoadCell: callbacks.onRemoveRoadCell,
    onSetBuildingActive: callbacks.onSetBuildingActive,
    onUpgradeResidence: callbacks.onUpgradeResidence,
  });
  const progression = createProgressionPanel({
    onResearchTech: callbacks.onResearchTech,
    onAdvanceAge: callbacks.onAdvanceAge,
  });
  const objective = createObjectivePanel();
  root.append(
    objective.element,
    stats.element,
    player.element,
    controls.element,
    inspection.element,
    progression.element,
  );

  // --- view switch -------------------------------------------------------------
  // The player screen is the game's interface; the cockpit is the diagnostic
  // surface behind one button. Both panels stay live, so switching costs no
  // rebuild and no state is lost (Step144).
  let currentView: ViewMode = initialViewMode();
  applyView = (mode: ViewMode): void => {
    currentView = mode;
    stats.element.hidden = mode !== "full";
    player.element.hidden = mode !== "player";
    controls.setViewMode(mode);
    persistViewMode(mode);
  };
  applyView(currentView);

  // --- status line -------------------------------------------------------------
  const status = document.createElement("div");
  status.className = "nova-status";
  root.appendChild(status);

  // Tier2 accessibility: visually hidden polite live regions. The visual
  // status/alerts stay as-is; announcements fire on outcome changes only
  // (never per tick).
  function liveRegion(dataKey: string): HTMLDivElement {
    const region = document.createElement("div");
    region.className = "nova-sr-only";
    region.dataset.announcer = dataKey;
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    root.appendChild(region);
    return region;
  }
  const statusAnnouncer = liveRegion("status");
  const alertAnnouncer = liveRegion("alerts");
  let lastAlertKinds = "";

  /** Stable alert identity for announcements: severity + message prefix up
   * to the first digit — numbers (stocks, ratios) change every tick and
   * must not re-trigger the live region. */
  function alertKind(message: string): string {
    const prefix = message.match(/^[^0-9]*/)?.[0] ?? message;
    return prefix.replace(/[\s:(·]+$/, "").toLowerCase();
  }

  // --- hover tooltip -----------------------------------------------------------
  const tooltip = document.createElement("div");
  tooltip.className = "nova-tooltip";
  tooltip.hidden = true;
  root.appendChild(tooltip);

  return {
    root,
    updateStats(statsNow: ColonyStats) {
      stats.updateStats(statsNow);
      player.updateStats(statsNow);
    },
    updateForecast(forecasts: ResourceForecast[]) {
      stats.updateForecast(forecasts);
      player.updateForecast(forecasts);
    },
    setStartHint(text: string | null) {
      stats.setStartHint(text);
      player.setStartHint(text);
    },
    setAlerts(alerts: Alert[]) {
      stats.setAlerts(alerts);
      player.setAlerts(alerts);
      // announce only when the alert *kinds* change (not every tick)
      const kinds = alerts.map((a) => `${a.severity}:${alertKind(a.message)}`).join("|");
      if (kinds === lastAlertKinds) return;
      const hadAlerts = lastAlertKinds !== "";
      lastAlertKinds = kinds;
      alertAnnouncer.textContent =
        alerts.length > 0
          ? `Alerts: ${alerts.map((a) => a.message).join(" · ")}`
          : hadAlerts
            ? "Alerts cleared"
            : "";
    },
    updateObjective: objective.update,
    updateProgression: progression.update,
    showInspection: inspection.showInspection,
    showDrillDown: inspection.showDrillDown,
    activeBuildType: controls.activeBuildType,
    roadMode: controls.roadMode,
    setAvailableBuildings: controls.setAvailableBuildings,
    setAgeLocked: controls.setAgeLocked,
    setAge: controls.setAge,
    setEventsConfig: controls.setEventsConfig,
    clearBuildSelection: controls.clearBuildSelection,
    setScenario: controls.setScenario,
    setViewMode: applyView,
    viewMode: () => currentView,
    setStatus(message: string, announce = true) {
      status.textContent = message;
      if (announce) statusAnnouncer.textContent = message;
    },
    showTooltip(text, clientX, clientY) {
      if (!text || clientX === undefined || clientY === undefined) {
        tooltip.hidden = true;
        return;
      }
      tooltip.textContent = text;
      tooltip.style.left = `${clientX + 14}px`;
      tooltip.style.top = `${clientY + 14}px`;
      tooltip.hidden = false;
    },
  };
}
