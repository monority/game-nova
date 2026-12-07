import { textButton } from "../../kit.js";
import { INSPECTION_ACTION } from "../../copy/inspection.js";
import type { InspectionInfo } from "../../inspectionPanel.js";

/**
 * The inspection panel's actions (Step163, out of `inspectionPanel.ts`): one
 * button per command the panel can offer, each reading the CURRENT selection
 * through a getter instead of a shared variable. The buttons clear the panel
 * only where the original did — after a removal.
 */

interface InspectionActions {
  mothball: HTMLButtonElement;
  reactivate: HTMLButtonElement;
  upgrade: HTMLButtonElement;
  removeBuilding: HTMLButtonElement;
  removeRoad: HTMLButtonElement;
}

interface ActionTargets {
  current(): InspectionInfo;
  clear(): void;
  onRemoveBuilding(id: string): void;
  onRemoveRoadCell(cell: string): void;
  onSetBuildingActive(id: string, active: boolean): void;
  onUpgradeResidence(id: string): void;
}

function buildingId(info: InspectionInfo): string | null {
  return info && info.kind === "building" ? info.id : null;
}

export function createInspectionActions(targets: ActionTargets): InspectionActions {
  const mothball = textButton(INSPECTION_ACTION.mothball, "deactivate-building", () => {
    const id = buildingId(targets.current());
    if (id !== null) targets.onSetBuildingActive(id, false);
  });
  const reactivate = textButton(INSPECTION_ACTION.reactivate, "reactivate-building", () => {
    const id = buildingId(targets.current());
    if (id !== null) targets.onSetBuildingActive(id, true);
  });
  const upgrade = textButton(INSPECTION_ACTION.upgrade, "upgrade-residence", () => {
    const id = buildingId(targets.current());
    if (id !== null) targets.onUpgradeResidence(id);
  });
  const removeBuilding = textButton(INSPECTION_ACTION.remove, "remove-building", () => {
    const id = buildingId(targets.current());
    if (id !== null) targets.onRemoveBuilding(id);
    targets.clear();
  });
  const removeRoad = textButton(INSPECTION_ACTION.removeRoad, "remove-road", () => {
    const info = targets.current();
    if (info && info.kind === "road") targets.onRemoveRoadCell(info.cell);
    targets.clear();
  });

  return { mothball, reactivate, upgrade, removeBuilding, removeRoad };
}
