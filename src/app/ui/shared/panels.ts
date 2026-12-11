import { createStatsPanel } from "@/app/ui/statsPanel.js";
import { createPlayerPanel } from "@/app/ui/playerPanel.js";
import { createControlsPanel } from "@/app/ui/controlsPanel.js";
import { createInspectionPanel } from "@/app/ui/inspectionPanel.js";
import { createProgressionPanel } from "@/app/ui/progressionPanel.js";
import { createObjectivePanel } from "@/app/ui/objectivePanel.js";
import { createResourceBar } from "@/app/ui/shared/hud/resourceBar.js";
import type { ViewMode } from "@/app/ui/viewMode.js";
import type { UiCallbacks } from "../../ui.js";

/**
 * Build the six panels and hand their callbacks through (Step163, out of
 * `ui.ts`). One argument per panel factory, one line of wiring each: the
 * facade below reads state and forwards intent, and never constructs a widget.
 */
export function createPanels(
  root: HTMLElement,
  callbacks: UiCallbacks,
  showView: (mode: ViewMode) => void,
) {
  const stats = createStatsPanel({
    onForecastRowClick: callbacks.onForecastRowClick,
    onShowPlayerView: () => showView("player"),
  });
  const player = createPlayerPanel({ onShowCockpit: () => showView("full") });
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
  });
  const progression = createProgressionPanel({
    onResearchTech: callbacks.onResearchTech,
    onAdvanceAge: callbacks.onAdvanceAge,
  });
  const objective = createObjectivePanel();
  const resources = createResourceBar();

  // La colonne de droite empile l'inspecteur et l'âge : deux panneaux posés en
  // absolu finissaient par se recouvrir dès que l'âge 2 ajoutait ses recherches
  // (mesuré 2026-12-10 : les boutons de l'inspecteur passaient dessous).
  const rightColumn = document.createElement("div");
  rightColumn.id = "right-column";
  rightColumn.append(inspection.element, progression.element);

  root.append(
    resources.element,
    objective.element,
    stats.element,
    player.element,
    controls.element,
    rightColumn,
  );
  return { resources, stats, player, controls, inspection, progression, objective };
}

