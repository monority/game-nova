import type { BuildingType } from "@/content/buildings.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { SPEED_SETTINGS, panel, row, textButton } from "./kit.js";
import { createPalette } from "./shared/palette.js";
import type { ViewMode } from "./viewMode.js";

/** Openings the menu can start the game from. Mirrors the domain's Opening
 * without importing a domain type into presentation (ADR-001). */
export type ScenarioId = "d2" | "empty";

/**
 * Controls panel: the bottom bar — build palette (owned by `palette.ts`), road
 * mode, save/load, overlay toggles, time controls, scenarios and the sandbox's
 * events knob.
 *
 * State is expressed as data-attributes / native attrs (selected, active,
 * disabled, hidden); nova.css paints them.
 */

interface ControlsPanel {
  element: HTMLDivElement;
  activeBuildType(): BuildingType | null;
  roadMode(): boolean;
  setAvailableBuildings(types: BuildingType[]): void;
  /** Buildings shown in the palette but locked behind a later age. */
  setAgeLocked(types: BuildingType[]): void;
  /** Current age: the material price printed on each button follows it. */
  setAge(age: number): void;
  /** Reconciles the events toggle/frequency labels with game state. */
  setEventsConfig(enabled: boolean, frequency: string): void;
  /** Clears the build selection (Step053 F8: after a successful placement).
   * No-op when nothing is selected; roads mode is untouched. */
  clearBuildSelection(): void;
  /** Reflects the opening the running game was started from. */
  setScenario(id: ScenarioId): void;
  /** Player view hides the simulation knobs (events toggle/frequency). */
  setViewMode(mode: ViewMode): void;
}

/** Overlay legend tooltips (states only). */
const OVERLAY_LEGENDS: Record<OverlayMode, string> = {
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

/** Mark one button active in its row; clears the siblings' data-active. */
function setActive(container: HTMLElement, active: HTMLElement | null): void {
  for (const child of container.children) {
    if (child === active) continue;
    delete (child as HTMLElement).dataset.active;
  }
  if (active) active.dataset.active = "true";
}

export function createControlsPanel(callbacks: {
  onBuildTypeSelected(type: BuildingType | null): void;
  onSpeedChanged(ticksPerSecond: number, id: string): void;
  onSave(): void;
  onLoad(): void;
  onResetSave(): void;
  onScenarioSelected(id: ScenarioId): void;
  onOverlayChanged(mode: OverlayMode): void;
  onEventsToggled(): void;
  onEventsFrequencyCycled(): void;
}): ControlsPanel {
  const { element } = panel("controls");
  const palette = createPalette({ onBuildTypeSelected: callbacks.onBuildTypeSelected });

  const saveButton = textButton("Save", "save", callbacks.onSave);
  const loadButton = textButton("Load", "load", callbacks.onLoad);

  // Destructive reset needs confirmation: first click arms (the armed
  // label is the confirmation prompt), second click within the window
  // deletes. Arming expires silently; nothing is ever deleted on arm.
  const RESET_LABEL = "Reset saved colony";
  const RESET_ARMED_LABEL = "Confirm reset?";
  const RESET_ARM_MS = 8000;
  let resetArmed = false;
  let resetTimer: ReturnType<typeof setTimeout> | undefined;
  function disarmReset(resetButton: HTMLButtonElement): void {
    resetArmed = false;
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer);
      resetTimer = undefined;
    }
    resetButton.textContent = RESET_LABEL;
    resetButton.title = "";
  }
  const resetButton = textButton(RESET_LABEL, "reset-save", () => {
    if (!resetArmed) {
      resetArmed = true;
      resetButton.textContent = RESET_ARMED_LABEL;
      resetButton.title = "Click again to delete the saved colony";
      resetTimer = setTimeout(() => disarmReset(resetButton), RESET_ARM_MS);
      return;
    }
    disarmReset(resetButton);
    callbacks.onResetSave();
  });

  // Scenario menu (openings): each entry restarts the game. Replacing the
  // state is the same act as Load — no confirmation, so Save first to keep
  // the colony you are leaving.
  const scenarioRow = row("nova-row--gap");
  const SCENARIOS: Array<[ScenarioId, string, string]> = [
    [
      "d2",
      "Day-0 colony",
      "New game: the shipped day-0 colony — 22 buildings, 10 roads, 10 colonists, no workshop (Age 1 is the stone age).",
    ],
    [
      "empty",
      "Empty board",
      "New game: a bare board — the Colony Center alone, no roads, no colonists.",
    ],
  ];
  const scenarioButtons = new Map<ScenarioId, HTMLButtonElement>();
  for (const [id, label, title] of SCENARIOS) {
    const button = textButton(label, "scenario-" + id, () => {
      callbacks.onScenarioSelected(id);
      setScenario(id);
    });
    button.classList.add("nova-scenario-btn");
    button.title = title;
    scenarioButtons.set(id, button);
    scenarioRow.appendChild(button);
  }

  function setScenario(id: ScenarioId): void {
    const active = scenarioButtons.get(id);
    if (active) setActive(scenarioRow, active);
  }

  // Events on/off and their frequency are a sandbox knob, not a decision the
  // player makes about the colony: the player view does not show them.
  function setViewMode(mode: ViewMode): void {
    element.dataset.view = mode;
  }

  const speedRow = row("nova-row--gap nova-row--mt");
  for (const setting of SPEED_SETTINGS) {
    const button = textButton(setting.id, `speed-${setting.id}`, () => {
      callbacks.onSpeedChanged(setting.ticksPerSecond, setting.id);
      setActive(speedRow, button);
    });
    button.classList.add("nova-speed-btn");
    speedRow.appendChild(button);
  }

  const controlsRow = row("nova-row--gap nova-row--wrap");
  controlsRow.append(palette.roadButton, saveButton, loadButton, resetButton);

  const overlayRow = row("nova-row--gap nova-row--mt");
  const overlayModes: Array<[OverlayMode, string]> = [
    ["none", "No overlay"],
    ["staffing", "Employment"],
    ["deposits", "Deposits"],
    ["food", "Food"],
    ["water", "Water"],
    ["pollution", "Pollution"],
    ["population", "Population"],
    ["logistics", "Logistics"],
  ];
  for (const [mode, label] of overlayModes) {
    const button = textButton(label, `overlay-${mode}`, () => {
      callbacks.onOverlayChanged(mode);
      setActive(overlayRow, button);
    });
    button.classList.add("nova-overlay-btn");
    button.title = OVERLAY_LEGENDS[mode];
    overlayRow.appendChild(button);
  }

  // Events configuration (Step047): master toggle + frequency cursor.
  // Labels are reconciled from game state by setEventsConfig.
  const eventsRow = row("nova-row--gap nova-row--mt nova-events-row");
  const eventsToggle = textButton("Events: off", "events-toggle", () => {
    callbacks.onEventsToggled();
  });
  const eventsFrequency = textButton("Frequency: normal", "events-frequency", () => {
    callbacks.onEventsFrequencyCycled();
  });
  eventsRow.append(eventsToggle, eventsFrequency);

  element.append(scenarioRow, controlsRow, palette.element, overlayRow, speedRow, eventsRow);

  // Tier2: refreshStats runs every tick — only touch the DOM when the visible
  // labels changed.
  function setEventsConfig(enabled: boolean, frequency: string): void {
    const toggleLabel = enabled ? "Events: on" : "Events: off";
    if (eventsToggle.textContent !== toggleLabel) {
      eventsToggle.textContent = toggleLabel;
      eventsToggle.dataset.active = enabled ? "true" : "false";
    }
    const frequencyLabel = `Frequency: ${frequency}`;
    if (eventsFrequency.textContent !== frequencyLabel) {
      eventsFrequency.textContent = frequencyLabel;
    }
  }

  return {
    element,
    activeBuildType: palette.activeBuildType,
    roadMode: palette.roadMode,
    setAvailableBuildings: palette.setAvailable,
    setAgeLocked: palette.setAgeLocked,
    setAge: palette.setAge,
    setEventsConfig,
    clearBuildSelection: palette.clearSelection,
    setScenario,
    setViewMode,
  };
}
