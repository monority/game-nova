import type { BuildingType } from "@/content/buildings.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { panel, row, textButton } from "./kit.js";
import { createPalette } from "./shared/palette.js";
import type { PaletteStock } from "./shared/costLabel.js";
import type { PaletteLock } from "./shared/paletteLock.js";
import type { ViewMode } from "./viewMode.js";
import { createScenarioRow, type ScenarioId } from "./shared/controls/scenarios.js";
import { createOverlayRow } from "./shared/controls/overlays.js";
import { createSpeedRow } from "./shared/controls/speed.js";
import { createEventsRow } from "./shared/controls/events.js";
import { createResetButton } from "./shared/controls/reset.js";
import { CONTROLS_COPY } from "./copy/controls.js";

/** Openings the menu can start the game from. Mirrors the domain's Opening
 * without importing a domain type into presentation (ADR-001). */
export type { ScenarioId } from "./shared/controls/scenarios.js";

/**
 * Controls panel: the bottom bar — build palette (owned by `palette.ts`), road
 * mode, save/load, overlay toggles, time controls, scenarios and the sandbox's
 * events knob. Step163 moved each row into `shared/controls/`, so this file is the
 * layout and the panel's public surface, not nine widgets in a trench coat.
 *
 * State is expressed as data-attributes / native attrs (selected, active,
 * disabled, hidden); nova.css paints them.
 */

interface ControlsPanel {
  element: HTMLDivElement;
  activeBuildType(): BuildingType | null;
  roadMode(): boolean;
  setAvailableBuildings(types: BuildingType[]): void;
  /** Buildings shown in the palette but locked behind an age or a technology. */
  setLocked(locks: PaletteLock[]): void;
  /** Current age: the material price printed on each button follows it. */
  setAge(age: number): void;
  /** Current stocks: a price the colony cannot pay turns red. */
  setStock(stock: PaletteStock): void;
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

function dockLabel(text: string): HTMLDivElement {
  const label = document.createElement("div");
  label.className = "nova-dock-label";
  label.textContent = text;
  return label;
}

/** Un bloc nommé de la colonne d'outils : label 10 px + rangée. */
function toolGroup(label: string, content: HTMLElement): HTMLDivElement {
  const group = document.createElement("div");
  group.className = "nova-tool-group";
  group.append(dockLabel(label), content);
  return group;
}

interface DockParts {
  palette: HTMLElement;
  scenarios: HTMLElement;
  actions: HTMLElement;
  speed: HTMLElement;
  overlays: HTMLElement;
  reset: HTMLElement;
  events: HTMLElement;
}

/**
 * La barre du bas : la palette prend la largeur qui reste, les outils une
 * colonne fixe, et les calques ferment la rangée. La destruction est séparée
 * du reste : un geste irréversible ne se pose pas entre « Charger » et « 2× ».
 */
function assembleDock(parts: DockParts): HTMLDivElement {
  const build = document.createElement("div");
  build.className = "nova-build";
  build.append(dockLabel(CONTROLS_COPY.barBuild), parts.palette);

  const tools = document.createElement("div");
  tools.className = "nova-tools";
  tools.append(
    toolGroup(CONTROLS_COPY.barSession, parts.scenarios),
    toolGroup(CONTROLS_COPY.barTools, parts.actions),
    toolGroup(CONTROLS_COPY.barSpeed, parts.speed),
  );

  const main = document.createElement("div");
  main.className = "nova-dock-main";
  main.append(build, tools);

  const overlays = document.createElement("div");
  overlays.className = "nova-overlay-row";
  const resetSlot = document.createElement("div");
  resetSlot.className = "nova-reset-slot";
  resetSlot.appendChild(parts.reset);
  // Step179 L6 : les calques sont un menu, et l'effacement (irréversible) vit
  // au bout de la rangée, jamais entre « Charger » et la vitesse.
  overlays.append(parts.overlays, parts.events, resetSlot);

  const dock = document.createElement("div");
  dock.className = "nova-dock";
  dock.append(main, overlays);
  return dock;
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

  const saveButton = textButton(CONTROLS_COPY.save, "save", callbacks.onSave);
  const loadButton = textButton(CONTROLS_COPY.load, "load", callbacks.onLoad);
  const resetButton = createResetButton(callbacks.onResetSave);

  const scenario = createScenarioRow(callbacks.onScenarioSelected);
  const overlays = createOverlayRow(callbacks.onOverlayChanged);
  const speed = createSpeedRow(callbacks.onSpeedChanged);
  const events = createEventsRow({
    onToggled: callbacks.onEventsToggled,
    onFrequencyCycled: callbacks.onEventsFrequencyCycled,
  });
  const controlsRow = row("nova-row--gap nova-row--wrap");
  controlsRow.append(palette.roadButton, saveButton, loadButton);

  element.appendChild(
    assembleDock({
      palette: palette.element,
      scenarios: scenario.row,
      actions: controlsRow,
      speed,
      overlays,
      reset: resetButton,
      events: events.row,
    }),
  );

  // Events on/off and their frequency are a sandbox knob, not a decision the
  // player makes about the colony: the player view does not show them.
  function setViewMode(mode: ViewMode): void {
    element.dataset.view = mode;
  }

  return {
    element,
    activeBuildType: palette.activeBuildType,
    roadMode: palette.roadMode,
    setAvailableBuildings: palette.setAvailable,
    setLocked: palette.setLocked,
    setAge: palette.setAge,
    setStock: palette.setStock,
    setEventsConfig: events.setConfig,
    clearBuildSelection: palette.clearSelection,
    setScenario: scenario.setScenario,
    setViewMode,
  };
}
