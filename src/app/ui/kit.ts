import type { BuildingType } from "@/content/buildings.js";

/**
 * UI kit: element factories for the panel components (Step031).
 * Visuals live in src/styles/nova.css — factories only set semantic
 * classes and data attributes; JS never paints styles here.
 */

interface SpeedSetting {
  id: "pause" | "1x" | "2x" | "4x" | "8x";
  ticksPerSecond: number; // 0 for pause
}

export const SPEED_SETTINGS: SpeedSetting[] = [
  { id: "pause", ticksPerSecond: 0 },
      { id: "1x", ticksPerSecond: 1 },
      { id: "2x", ticksPerSecond: 2 },
      { id: "4x", ticksPerSecond: 4 },
      { id: "8x", ticksPerSecond: 8 },
];

/** Base palette order (palette entries carry their own age gates). The anchor
 * heads the list, and the session HIDES it once one stands: placing the Center
 * is the village's first move (Step167), not a buildable after that. */
export const PALETTE_TYPES: BuildingType[] = [
  "colonyCenter",
  "residence",
  "gatheringHut",
  "farm",
  "well",
  "workshop",
  "lumberCamp",
  "quarry",
  "park",
  "warehouse",
];

/** Themed absolutely positioned panel; position/layout rules live in CSS (#stats etc.). */
export function panel(id: string): { element: HTMLDivElement } {
  const element = document.createElement("div");
  element.id = id;
  element.className = "nova-panel";
  return { element };
}

/** Themed action button with a stable `data-action` selector key. */
export function textButton(
  label: string,
  datasetKey: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.textContent = label;
  button.dataset.action = datasetKey;
  button.className = "nova-btn";
  button.addEventListener("click", onClick);
  return button;
}

/** Muted explanatory line (states only, never instructions). */
export function staticNote(text: string, extraClass?: string): HTMLDivElement {
  const note = document.createElement("div");
  note.textContent = text;
  note.className = extraClass ? `nova-note ${extraClass}` : "nova-note";
  return note;
}

/** Uppercase section header; `loose` uses the 8px top margin variant. */
export function sectionHeader(text: string, loose = false): HTMLDivElement {
  const header = document.createElement("div");
  header.textContent = text;
  header.className = loose ? "nova-section nova-section--loose" : "nova-section";
  return header;
}


/** Persistent stat row (Tier2): stable DOM node; `set` writes only when
 * the text/class actually changed — no per-tick childList churn. */
export interface LiveStatRow {
  element: HTMLDivElement;
  set(value: string, valueClass?: string): void;
}

export function liveStatRow(label: string): LiveStatRow {
  const element = document.createElement("div");
  element.className = "nova-row nova-row--between";
  const labelSpan = document.createElement("span");
  labelSpan.textContent = label;
  const valueSpan = document.createElement("span");
  element.append(labelSpan, valueSpan);
  let lastValue: string | null = null;
  let lastClass: string | null = null;
  return {
    element,
    set(value: string, valueClass?: string): void {
      if (value !== lastValue) {
        valueSpan.textContent = value;
        lastValue = value;
      }
      const cls = valueClass ?? "";
      if (cls !== lastClass) {
        valueSpan.className = cls;
        lastClass = cls;
      }
    },
  };
}

/** Row-shaped div with layout classes (gap/margin variants). */
/** Mark one button active in its row; clears the siblings' data-active. */
export function setActive(container: HTMLElement, active: HTMLElement | null): void {
  for (const child of container.children) {
    if (child === active) continue;
    delete (child as HTMLElement).dataset.active;
  }
  if (active) active.dataset.active = "true";
}

export function row(extraClasses: string): HTMLDivElement {
  const div = document.createElement("div");
  div.className = `nova-row ${extraClasses}`.trim();
  return div;
}
