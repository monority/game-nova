import type { BuildingType } from "@/content/buildings.js";
import type { ColonyStats } from "@/application/queries/stats.js";
import type { ResourceContributors, ResourceForecast, Alert, SurvivalResource } from "@/application/queries/analysis.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import type { ViewMode } from "@/app/ui/viewMode.js";
import { createViewSwitch } from "@/app/ui/viewSwitch.js";
import { createPanels } from "@/app/ui/shared/panels.js";
import type { PaletteLock } from "@/app/ui/shared/paletteLock.js";
import type { ScenarioId } from "@/app/ui/controlsPanel.js";
import type { InspectionInfo, RemoveBuildingInfo, RemoveRoadInfo } from "@/app/ui/inspectionPanel.js";
import type { ProgressionInfo } from "@/app/ui/progressionPanel.js";
import type { ObjectiveInfo } from "@/app/ui/objectivePanel.js";
import { createStatusLine } from "@/app/ui/status.js";
import { createAlertAnnouncer } from "@/app/ui/alertsAnnouncer.js";
import { createTooltip } from "@/app/ui/tooltip.js";

/**
 * DOM UI (presentation only): displays derived state, collects player
 * intent, dispatches commands. No simulation rules live here.
 *
 * Step029 split: panels live in ./ui/ (stats, controls, inspection,
 * progression); this module is the thin orchestrator that assembles
 * them and exposes the stable Ui facade used by the app entry (main.ts).
 * Step163 moved the status line, the announcements and the tooltip out too,
 * so nothing here paints beyond assembling the panels.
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
  /** Cards visible in the palette but held back by an age or a technology. */
  setLocked(locks: PaletteLock[]): void;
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
  onOverlayChanged(mode: OverlayMode): void;
  onEventsToggled(): void;
  onEventsFrequencyCycled(): void;
  onForecastRowClick(resource: SurvivalResource): void;
  onResearchTech(techId: string): void;
  onAdvanceAge(): void;
}

/**
 * Every surface the UI is made of, built once, in the order they depend on
 * each other: the panels first (the switch needs their elements), then the
 * view switch (the panels' own buttons call back into it), then the three
 * channels at the root — status, announcements, tooltip.
 */
function createShell(root: HTMLElement, callbacks: UiCallbacks) {
  /** Set below, once both panels exist (they call it from their own button). */
  let applyView: ((mode: ViewMode) => void) | null = null;
  const panels = createPanels(root, callbacks, (mode) => applyView?.(mode));

  // The player screen is the game's interface; the cockpit is the diagnostic
  // surface behind one button (Step163: the switch lives in viewSwitch.ts).
  const viewSwitch = createViewSwitch({
    stats: panels.stats.element,
    player: panels.player.element,
    controls: panels.controls,
  });
  applyView = viewSwitch.apply;
  applyView(viewSwitch.current());

  // Tier2 accessibility: visually hidden polite live regions. The visual
  // status/alerts stay as-is; announcements fire on outcome changes only
  // (never per tick). Step163 moved each channel to its own module.
  return {
    ...panels,
    viewSwitch,
    statusLine: createStatusLine(root),
    announceAlerts: createAlertAnnouncer(root),
    showTooltip: createTooltip(root),
  };
}

export function createUi(container: HTMLElement, callbacks: UiCallbacks): Ui {
  const root = document.createElement("div");
  root.id = "ui";
  container.appendChild(root);
  const {
    resources,
    stats,
    player,
    controls,
    inspection,
    progression,
    objective,
    viewSwitch,
    statusLine,
    announceAlerts,
    showTooltip,
  } = createShell(root, callbacks);

  return {
    root,
    updateStats(statsNow: ColonyStats) {
      resources.update(statsNow);
      stats.updateStats(statsNow);
      player.updateStats(statsNow);
      controls.setStock(statsNow.resources);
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
      announceAlerts(alerts);
    },
    updateObjective: objective.update,
    updateProgression: progression.update,
    showInspection: inspection.showInspection,
    showDrillDown: inspection.showDrillDown,
    activeBuildType: controls.activeBuildType,
    roadMode: controls.roadMode,
    setAvailableBuildings: controls.setAvailableBuildings,
    setLocked: controls.setLocked,
    setAge: controls.setAge,
    setEventsConfig: controls.setEventsConfig,
    clearBuildSelection: controls.clearBuildSelection,
    setScenario: controls.setScenario,
    setViewMode: viewSwitch.apply,
    viewMode: viewSwitch.current,
    setStatus: statusLine.setStatus,
    showTooltip,
  };
}
