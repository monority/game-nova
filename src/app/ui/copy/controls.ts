import type { OverlayMode } from "@/renderer/overlay.js";

/**
 * The controls bar's words (Step163): scenario titles, overlay legends, the
 * reset confirmation and the events knob. The bar decides what is shown and
 * enabled; this file decides what it says.
 */

export const CONTROLS_COPY = {
  save: "Save",
  load: "Load",
  reset: "Reset saved colony",
  resetArmed: "Confirm reset?",
  resetArmedTitle: "Click again to delete the saved colony",
  eventsOn: "Events: on",
  eventsOff: "Events: off",
  frequency: (frequency: string) => `Frequency: ${frequency}`,
  roadFree: "Road (free)",
  roadPrice: (perCell: number) => `Road (${perCell}$/cell)`,
} as const;

export const SCENARIO_COPY = {
  d2: {
    label: "Day-0 colony",
    title:
      "New game: the shipped day-0 colony — 22 buildings, 10 roads, 10 colonists, no workshop (Age 1 is the stone age).",
  },
  empty: {
    label: "Empty board",
    title: "New game: a bare board — the Colony Center alone, no roads, no colonists.",
  },
} as const;

/** Overlay legend tooltips (states only). */
export const OVERLAY_LEGENDS: Record<OverlayMode, string> = {
  none: "No overlay tinting",
  staffing: "Employment: green staffed · amber idle (no workers or no road) · gray mothballed",
  deposits: "Deposits: markers show remaining wood/stone",
  food: "Food: farms show the colony food balance — green ok · amber deficit · gray not producing",
  water: "Water: wells show the colony water balance — green ok · amber deficit · gray not producing",
  pollution:
    "Pollution: emitters green clean (quality ≥ 50) · amber dirty (quality < 50) · gray inactive · parks green active",
  population:
    "Population: residences green while growth is possible · amber when housing is full (growth capped) · gray mothballed",
  logistics:
    "Logistics: hubs (warehouses, Center) green · extraction sites green at full rate · amber decayed by road distance to the warehouse · gray inactive",
};

export const OVERLAY_LABEL: Record<OverlayMode, string> = {
  none: "No overlay",
  staffing: "Employment",
  deposits: "Deposits",
  food: "Food",
  water: "Water",
  pollution: "Pollution",
  population: "Population",
  logistics: "Logistics",
};
