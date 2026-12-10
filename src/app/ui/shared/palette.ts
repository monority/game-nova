import type { BuildingType } from "@/content/buildings.js";
import { BUILDING_DEFINITIONS, buildingMaterialCost } from "@/content/buildings.js";
import { roadMoneyCostPerCell } from "@/content/roads.js";
import { PALETTE_TYPES, row } from "../kit.js";
import {
  BUILDING_DETAIL,
  ageLockedLabel,
  ageLockedTitle,
  paletteButtonLabel,
} from "../copy/buildings.js";
import { CONTROLS_COPY } from "../copy/controls.js";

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
 * Button label without the age suffix (base palette labels). The material part
 * is read PER AGE (`buildingMaterialCost`): a house shows `3w` in the stone age
 * and `3pl` from Age 2, which is what the command actually charges.
 */
function paletteLabel(type: BuildingType, age: number): string {
  const definition = BUILDING_DEFINITIONS[type];
  const material = buildingMaterialCost(type, age);
  const cost = [
    definition.moneyCost > 0 ? `${definition.moneyCost}$` : "",
    material.wood > 0 ? `${material.wood}w` : "",
    material.planks > 0 ? `${material.planks}pl` : "",
    definition.stoneCost > 0 ? `${definition.stoneCost}st` : "",
  ].filter((part) => part.length > 0);
  return paletteButtonLabel(definition.displayName, cost);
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
    if (state.locked.includes(type)) {
      const requiredAge = BUILDING_DEFINITIONS[type].requiredAge ?? 1;
      // Tier2: only touch the DOM when the visible state changed
      const label = ageLockedLabel(paletteLabel(type, state.age), requiredAge);
      const lockedTitle = ageLockedTitle(requiredAge);
      if (button.textContent !== label) button.textContent = label;
      if (button.title !== lockedTitle) button.title = lockedTitle;
      button.dataset.locked = "true";
      button.disabled = true;
      button.hidden = false;
    } else if (state.available.includes(type)) {
      const label = paletteLabel(type, state.age);
      if (button.textContent !== label) button.textContent = label;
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
  button.textContent = paletteLabel(type, age);
  button.className = "nova-btn";
  button.title = BUILDING_DETAIL[type];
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

export function createPalette(callbacks: {
  onBuildTypeSelected(type: BuildingType | null): void;
}): Palette {
  let selectedType: BuildingType | null = null;
  let roadsEnabled = false;
  /** Last selection announced through onBuildTypeSelected (undefined = road mode). */
  let announcedSelection: BuildingType | null | undefined;
  let availableTypes: BuildingType[] = [...PALETTE_TYPES];
  let ageLockedTypes: BuildingType[] = [];
  let currentAge = 1;

  const element = row("nova-row--gap");
  for (const type of PALETTE_TYPES) {
    element.appendChild(createBuildButton(type, currentAge, toggleBuild));
  }
  const roadButton = createRoadButton(currentAge, () => {
    setRoads(!roadsEnabled);
    refresh();
  });

  function toggleBuild(type: BuildingType): void {
    selectedType = selectedType === type ? null : type;
    if (selectedType) setRoads(false);
    refresh();
  }

  function applyVisibility(): void {
    reconcilePalette(element, roadButton, {
      available: availableTypes,
      locked: ageLockedTypes,
      age: currentAge,
    });
  }

  function refresh(): void {
    paintSelection(element, roadButton, selectedType, roadsEnabled);
    // Announce only on effective change (Step053): refresh runs on every tick
    // via setAvailable — per-tick callbacks would wipe unrelated status.
    const effective = selectedType ?? (roadsEnabled ? undefined : null);
    if (effective !== announcedSelection) {
      announcedSelection = effective;
      if (effective !== undefined) callbacks.onBuildTypeSelected(effective);
    }
  }

  function setRoads(enabled: boolean): void {
    roadsEnabled = enabled;
    if (enabled) selectedType = null;
  }

  // initial paint: createUi's caller (boot) runs a refreshStats() right after
  // creation, which applies the age locks
  refresh();

  return {
    element,
    roadButton,
    activeBuildType: () => selectedType,
    roadMode: () => roadsEnabled,
    setAvailable: (types) => {
      if (sameTypes(availableTypes, types)) return;
      availableTypes = [...types];
      if (selectedType && !availableTypes.includes(selectedType)) selectedType = null;
      applyVisibility();
      refresh();
    },
    setAgeLocked: (types) => {
      if (sameTypes(ageLockedTypes, types)) return;
      ageLockedTypes = [...types];
      applyVisibility();
      refresh();
    },
    setAge: (age) => {
      if (age === currentAge) return;
      currentAge = age;
      // The price is part of the label, so an age change re-labels the whole row.
      applyVisibility();
    },
    clearSelection: () => {
      if (selectedType === null) return;
      selectedType = null;
      refresh();
    },
  };
}
