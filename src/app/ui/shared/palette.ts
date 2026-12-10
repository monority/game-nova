import type { BuildingType } from "@/content/buildings.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { roadMoneyCostPerCell } from "@/content/roads.js";
import { PALETTE_TYPES, row } from "../kit.js";
import { BUILDING_DETAIL } from "../copy/buildings.js";
import { CONTROLS_COPY } from "../copy/controls.js";
import { paintPaletteButton } from "./costLabel.js";

/**
 * The build palette (Step153 split out of `controlsPanel.ts`): one button per
 * building, its price, its age lock, and the placement selection it owns.
 *
 * Split because it is the one part of the bar with STATE the rest of the app
 * reads: `input.ts` asks "what is selected, is road mode on?", while save, load,
 * speed and overlays are pure buttons. Two reasons to change, two files.
 * Step163 moved the row reconciliation and the two button factories out of
 * `createPalette`, so the state machine, the painting and the widgets no longer
 * share one 130-line function.
 * State is expressed as data-attributes (selected, locked) + native
 * hidden/disabled; nova.css paints them.
 */

/**
 * Button content (name + price chips in the resource icons) is painted by
 * `./costLabel.ts`; the age's material is read there from the same
 * `buildingMaterialCost` the command charges, so a house shows timber in the
 * stone age and planks from Age 2.
 */
function lockAgeOf(type: BuildingType, locked: BuildingType[]): number | null {
  if (!locked.includes(type)) return null;
  return BUILDING_DEFINITIONS[type].requiredAge ?? 1;
}

/** Tier2: refreshStats runs every tick — skip reconciliation when the palette
 * inputs did not change (same list, same order). */
function sameTypes(a: BuildingType[], b: BuildingType[]): boolean {
  return a.length === b.length && a.every((type, i) => type === b[i]);
}

interface PaletteVisibility {
  available: BuildingType[];
  locked: BuildingType[];
  age: number;
}

/**
 * One place that reconciles palette state: native hidden/disabled attributes
 * plus data-locked; CSS paints the three states. The road price follows the
 * age like every other label (Step153): Age 1 and Age 2 pave for nothing, Age 3
 * charges per cell.
 */
function reconcilePalette(
  element: HTMLElement,
  roadButton: HTMLButtonElement,
  state: PaletteVisibility,
): void {
  const roadCost = roadMoneyCostPerCell({ age: state.age });
  const roadLabel = roadCost > 0 ? CONTROLS_COPY.roadPrice(roadCost) : CONTROLS_COPY.roadFree;
  if (roadButton.textContent !== roadLabel) roadButton.textContent = roadLabel;

  for (const child of element.children) {
    const button = child as HTMLButtonElement;
    const type = button.dataset.buildType as BuildingType;
    const lockAge = lockAgeOf(type, state.locked);
    // Tier2: costLabel repaints only when the age or the lock changed.
    paintPaletteButton(button, type, state.age, lockAge);
    if (lockAge !== null) {
      button.dataset.locked = "true";
      button.disabled = true;
      button.hidden = false;
    } else if (state.available.includes(type)) {
      if (button.title !== BUILDING_DETAIL[type]) button.title = BUILDING_DETAIL[type];
      delete button.dataset.locked;
      button.disabled = false;
      button.hidden = false;
    } else {
      button.hidden = true;
      button.disabled = true;
    }
  }
}

/** Paint the selection: one data-selected on the chosen build, one active road. */
function paintSelection(
  element: HTMLElement,
  roadButton: HTMLButtonElement,
  selected: BuildingType | null,
  roads: boolean,
): void {
  for (const child of element.children) {
    const button = child as HTMLElement;
    if (button.dataset.buildType === selected) button.dataset.selected = "true";
    else delete button.dataset.selected;
  }
  if (roads) roadButton.dataset.active = "true";
  else delete roadButton.dataset.active;
}

function createBuildButton(
  type: BuildingType,
  age: number,
  onToggle: (type: BuildingType) => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.dataset.buildType = type;
  button.className = "nova-btn";
  button.title = BUILDING_DETAIL[type];
  paintPaletteButton(button, type, age, null);
  button.addEventListener("click", () => onToggle(type));
  return button;
}

function createRoadButton(age: number, onToggle: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.dataset.road = "true";
  button.textContent = CONTROLS_COPY.roadPrice(roadMoneyCostPerCell({ age }));
  button.className = "nova-btn";
  button.addEventListener("click", onToggle);
  return button;
}

interface Palette {
  /** The row of build buttons (one per PALETTE_TYPES entry, fixed at build). */
  element: HTMLElement;
  /** The road toggle: the controls bar places it with save/load. */
  roadButton: HTMLButtonElement;
  activeBuildType(): BuildingType | null;
  roadMode(): boolean;
  setAvailable(types: BuildingType[]): void;
  /** Buildings shown in the palette but locked behind a later age. */
  setAgeLocked(types: BuildingType[]): void;
  /** Current age: the material price printed on each button follows it. */
  setAge(age: number): void;
  /** Clears the build selection (Step053 F8: after a successful placement).
   * No-op when nothing is selected; roads mode is untouched. */
  clearSelection(): void;
}

/**
 * What the age makes available, what it holds back, and the price label the
 * row prints. One object, one source of truth, and every real change repaints
 * through the palette's own `refresh`.
 */
function createInventory(
  element: HTMLElement,
  roadButton: HTMLButtonElement,
  refresh: () => void,
): {
  age(): number;
  setAvailable(types: BuildingType[]): void;
  setAgeLocked(types: BuildingType[]): void;
  setAge(age: number): void;
} {
  let availableTypes: BuildingType[] = [...PALETTE_TYPES];
  let ageLockedTypes: BuildingType[] = [];
  let currentAge = 1;

  const applyVisibility = (): void => {
    reconcilePalette(element, roadButton, {
      available: availableTypes,
      locked: ageLockedTypes,
      age: currentAge,
    });
  };

  return {
    age: () => currentAge,
    setAvailable(types) {
      if (sameTypes(availableTypes, types)) return;
      availableTypes = [...types];
      applyVisibility();
      refresh();
    },
    setAgeLocked(types) {
      if (sameTypes(ageLockedTypes, types)) return;
      ageLockedTypes = [...types];
      applyVisibility();
      refresh();
    },
    setAge(age) {
      if (age === currentAge) return;
      currentAge = age;
      // The price is part of the label, so an age change re-labels the row.
      applyVisibility();
    },
  };
}

/** What the palette is pointing at: a build type, road mode, or nothing. */
interface Selection {
  type: BuildingType | null;
  roads: boolean;
  /** Last selection announced (undefined = road mode). */
  announced: BuildingType | null | undefined;
}

function paintSelectionState(
  element: HTMLElement,
  roadButton: HTMLButtonElement,
  selection: Selection,
  announce: (type: BuildingType | null) => void,
): void {
  paintSelection(element, roadButton, selection.type, selection.roads);
  // Announce only on effective change (Step053): refresh runs on every tick
  // via setAvailable — per-tick callbacks would wipe unrelated status.
  const effective = selection.type ?? (selection.roads ? undefined : null);
  if (effective === selection.announced) return;
  selection.announced = effective;
  if (effective !== undefined) announce(effective);
}

export function createPalette(callbacks: {
  onBuildTypeSelected(type: BuildingType | null): void;
}): Palette {
  const selection: Selection = { type: null, roads: false, announced: undefined };
  const element = row("nova-row--gap nova-palette");
  const refresh = (): void =>
    paintSelectionState(element, roadButton, selection, callbacks.onBuildTypeSelected);
  const roadButton = createRoadButton(1, () => {
    setRoads(!selection.roads);
    refresh();
  });
  const inventory = createInventory(element, roadButton, refresh);
  for (const type of PALETTE_TYPES) {
    element.appendChild(createBuildButton(type, inventory.age(), toggleBuild));
  }

  function toggleBuild(type: BuildingType): void {
    selection.type = selection.type === type ? null : type;
    if (selection.type) setRoads(false);
    refresh();
  }

  function setRoads(enabled: boolean): void {
    selection.roads = enabled;
    if (enabled) selection.type = null;
  }

  // initial paint: createUi's caller (boot) runs a refreshStats() right after
  // creation, which applies the age locks
  refresh();

  return {
    element,
    roadButton,
    activeBuildType: () => selection.type,
    roadMode: () => selection.roads,
    setAvailable: (types) => {
      if (selection.type && !types.includes(selection.type)) {
        selection.type = null;
        refresh();
      }
      inventory.setAvailable(types);
    },
    setAgeLocked: inventory.setAgeLocked,
    setAge: inventory.setAge,
    clearSelection: () => {
      if (selection.type === null) return;
      selection.type = null;
      refresh();
    },
  };
}
