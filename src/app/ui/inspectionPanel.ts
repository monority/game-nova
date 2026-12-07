import type { ResourceContributors } from "@/application/queries/analysis.js";
import { panel } from "./kit.js";
import { createInspectionActions } from "./shared/inspection/actions.js";
import { renderBuilding } from "./shared/inspection/building.js";
import { renderDrillDown } from "./shared/inspection/drilldown.js";

/**
 * Inspection panel: the right column — building inspection (with
 * mothball/remove actions) and analysis drill-down share this panel;
 * the latest selection wins. Visibility = native hidden attribute.
 *
 * Step163: the buttons, the building half and the drill-down moved to
 * `inspection/`, so this file owns the panel's one piece of state — what is
 * currently shown — and the clearing rule that must hold whenever it changes.
 */

export interface RemoveBuildingInfo {
  kind: "building";
  id: string;
  label: string;
  detail?: string;
  active: boolean;
  /** Staffing state line for workplaces (states only, Step025). */
  staffing?: string;
  /**
   * Why the building is not producing, in the player's words (W1). Comes from
   * the simulation's own assignment verdict — the panel never derives it.
   */
  activity?: string;
  /** Logistics line for extraction worksites (states only, Step050). */
  logistics?: string;
  /** Per-tick pollution contribution line (states only, Step056). */
  pollution?: string;
  /**
   * What this building does to the wood budget (2026-11-21): wood in reach for
   * a camp, the anchor's trickle, the park's regrowth. States only.
   */
  wood?: string;
  /**
   * Residence upgrade offer (Step104): the label states the price, and the
   * button exists only when the command would accept it — the panel never
   * shows an upgrade the simulation would refuse.
   */
  upgrade?: string;
}

export interface RemoveRoadInfo {
  kind: "road";
  cell: string;
  label: string;
}

export type InspectionInfo = RemoveBuildingInfo | RemoveRoadInfo | null;

interface InspectionPanel {
  element: HTMLDivElement;
  showInspection(info: InspectionInfo): void;
  showDrillDown(info: ResourceContributors | null): void;
}

export function createInspectionPanel(callbacks: {
  onRemoveBuilding(id: string): void;
  onRemoveRoadCell(cell: string): void;
  onSetBuildingActive(id: string, active: boolean): void;
  onUpgradeResidence(id: string): void;
}): InspectionPanel {
  let currentInspection: InspectionInfo = null;

  const { element } = panel("inspection");
  element.hidden = true;

  const inspectionLabel = document.createElement("div");
  inspectionLabel.className = "nova-label";

  function showInspection(info: InspectionInfo): void {
    currentInspection = info;
    element.innerHTML = "";
    if (!info) {
      element.hidden = true;
      return;
    }
    element.hidden = false;
    element.dataset.inspection = info.kind === "building" ? info.id : "road";
    delete element.dataset.drilldown;
    if (info.kind === "building") {
      renderBuilding(element, info, inspectionLabel, actions);
      return;
    }
    inspectionLabel.textContent = info.label;
    element.appendChild(inspectionLabel);
    element.appendChild(actions.removeRoad);
  }

  function showDrillDown(info: ResourceContributors | null): void {
    element.innerHTML = "";
    if (!info) {
      element.hidden = true;
      return;
    }
    renderDrillDown(element, info);
  }

  const actions = createInspectionActions({
    current: () => currentInspection,
    clear: () => showInspection(null),
    onRemoveBuilding: callbacks.onRemoveBuilding,
    onRemoveRoadCell: callbacks.onRemoveRoadCell,
    onSetBuildingActive: callbacks.onSetBuildingActive,
    onUpgradeResidence: callbacks.onUpgradeResidence,
  });

  return { element, showInspection, showDrillDown };
}
