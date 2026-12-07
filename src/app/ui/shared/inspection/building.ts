import { staticNote } from "../../kit.js";
import { colonyCenterNote } from "../../copy/inspection.js";
import type { RemoveBuildingInfo } from "../../inspectionPanel.js";

/**
 * The building half of the inspection panel (Step163): the label, then the
 * state lines the query produced, then the actions that apply — never an
 * offer the simulation would refuse (the upgrade line is absent, not
 * disabled, when `validateResidenceUpgrade` says no).
 */

interface BuildingActions {
  mothball: HTMLButtonElement;
  reactivate: HTMLButtonElement;
  upgrade: HTMLButtonElement;
  removeBuilding: HTMLButtonElement;
}

export function renderBuilding(
  element: HTMLElement,
  info: RemoveBuildingInfo,
  label: HTMLElement,
  actions: BuildingActions,
): void {
  label.textContent = info.label;
  element.appendChild(label);
  if (info.detail) element.appendChild(staticNote(info.detail, "nova-note--mb"));
  if (info.staffing) {
    const staffing = staticNote(info.staffing, "nova-note--mb");
    staffing.dataset.staffing = info.id;
    element.appendChild(staffing);
  }
  if (info.activity) {
    const activity = staticNote(info.activity, "nova-note--mb");
    activity.dataset.activity = info.id;
    element.appendChild(activity);
  }
  if (info.logistics) element.appendChild(staticNote(info.logistics, "nova-note--mb"));
  if (info.pollution) {
    const pollution = staticNote(info.pollution, "nova-note--mb");
    pollution.dataset.pollution = info.id;
    element.appendChild(pollution);
  }
  if (info.wood) {
    const wood = staticNote(info.wood, "nova-note--mb");
    wood.dataset.wood = info.id;
    element.appendChild(wood);
  }
  if (info.upgrade) {
    element.appendChild(staticNote(info.upgrade, "nova-note--mb"));
    element.appendChild(actions.upgrade);
  }
  if (info.id === "colony-center") {
    element.appendChild(staticNote(colonyCenterNote()));
  } else if (info.active) {
    element.appendChild(actions.mothball);
    element.appendChild(actions.removeBuilding);
  } else {
    element.appendChild(actions.reactivate);
    element.appendChild(actions.removeBuilding);
  }
}
