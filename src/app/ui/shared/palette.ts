import type { BuildingType } from "@/content/buildings.js";
import { row } from "../kit.js";
import { paintPaletteButton, paintRoadButton, type PaletteStock } from "./costLabel.js";
import { PALETTE_GROUPS } from "./paletteOrder.js";
import { createBuildButton, createGroupLabel, createRoadButton } from "./paletteItems.js";
import { lockOf, sameLocks, type PaletteLock } from "./paletteLock.js";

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

/** Tier2: refreshStats runs every tick — skip reconciliation when the palette
 * inputs did not change (same list, same order). */
function sameTypes(a: BuildingType[], b: BuildingType[]): boolean {
  return a.length === b.length && a.every((type, i) => type === b[i]);
}

interface PaletteVisibility {
  available: BuildingType[];
  locks: PaletteLock[];
  age: number;
  stock: PaletteStock | null;
}

/**
 * L'ordre est une donnée (`./paletteOrder.ts`) : deux sections nommées, l'une
 * pour ce qui fait vivre la colonie, l'autre pour ce qui la transforme, et la
 * route à la fin — elle se construit comme un bâtiment. La couleur de catégorie
 * reste sur le liseré de chaque carte (`./paletteItems.ts`).
 *
 * One place that reconciles palette state: native hidden/disabled attributes
 * plus data-locked; CSS paints the three states. The road price follows the
 * age like every other label (Step153): Age 1 and Age 2 pave for nothing, Age 3
 * charges per cell.
 */
function reconcilePalette(
  buttons: HTMLButtonElement[],
  roadButton: HTMLButtonElement,
  state: PaletteVisibility,
): void {
  // La route est une carte comme les autres : même glyphe, même mémoïsation.
  paintRoadButton(roadButton, state.age);

  for (const button of buttons) {
    const type = button.dataset.buildType as BuildingType;
    const lock = lockOf(type, state.locks);
    // Tier2: costLabel repaints only when the age, the lock or the
    // affordability changed.
    paintPaletteButton(button, type, state.age, lock, state.stock);
    if (lock !== null) {
      button.dataset.locked = "true";
      button.disabled = true;
      button.hidden = false;
    } else if (state.available.includes(type)) {
      // L'infobulle est posée par `paintPaletteButton` (même source que le prix).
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
  buttons: HTMLButtonElement[],
  roadButton: HTMLButtonElement,
  selected: BuildingType | null,
  roads: boolean,
): void {
  for (const button of buttons) {
    if (button.dataset.buildType === selected) button.dataset.selected = "true";
    else delete button.dataset.selected;
  }
  if (roads) roadButton.dataset.active = "true";
  else delete roadButton.dataset.active;
}

interface Palette {
  /** Les cartes de construction, groupées en sections, fixes au démarrage. */
  element: HTMLElement;
  /** Le mode route vit dans la palette ; la barre ne le place plus. */
  roadButton: HTMLButtonElement;
  activeBuildType(): BuildingType | null;
  roadMode(): boolean;
  setAvailable(types: BuildingType[]): void;
  /** Buildings shown in the palette but held back: by an age or a technology. */
  setLocked(locks: PaletteLock[]): void;
  /** Current age: the material price printed on each button follows it. */
  setAge(age: number): void;
  /** Current stocks: the cards paint an unaffordable price in red. */
  setStock(stock: PaletteStock): void;
  /** Clears the build selection (Step053 F8: after a successful placement).
   * No-op when nothing is selected; roads mode is untouched. */
  clearSelection(): void;
}

/** Le stock n'a bougé que s'il a bougé : quatre nombres, aucune allocation. */
function sameStock(a: PaletteStock | null, b: PaletteStock): boolean {
  return (
    a !== null &&
    a.wood === b.wood &&
    a.planks === b.planks &&
    a.stone === b.stone &&
    a.money === b.money
  );
}

/**
 * What the age makes available, what it holds back, and the price label the
 * row prints. One object, one source of truth, and every real change repaints
 * through the palette's own `refresh`.
 */
function createInventory(
  buttons: HTMLButtonElement[],
  roadButton: HTMLButtonElement,
  refresh: () => void,
): {
  age(): number;
  setAvailable(types: BuildingType[]): void;
  setLocked(locks: PaletteLock[]): void;
  setAge(age: number): void;
  setStock(stock: PaletteStock): void;
} {
  let availableTypes: BuildingType[] = PALETTE_GROUPS.flatMap(
    (group) => group.types,
  );
  let locks: PaletteLock[] = [];
  let currentAge = 1;
  let currentStock: PaletteStock | null = null;

  const applyVisibility = (): void => {
    reconcilePalette(buttons, roadButton, {
      available: availableTypes,
      locks,
      age: currentAge,
      stock: currentStock,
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
    setLocked(next) {
      if (sameLocks(locks, next)) return;
      locks = [...next];
      applyVisibility();
      refresh();
    },
    setAge(age) {
      if (age === currentAge) return;
      currentAge = age;
      // The price is part of the label, so an age change re-labels the row.
      applyVisibility();
    },
    setStock(stock) {
      if (sameStock(currentStock, stock)) return;
      currentStock = stock;
      // The paint memo decides which cards actually change (a stock moving
      // while every price stays payable is no DOM work).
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
  buttons: HTMLButtonElement[],
  roadButton: HTMLButtonElement,
  selection: Selection,
  announce: (type: BuildingType | null) => void,
): void {
  paintSelection(buttons, roadButton, selection.type, selection.roads);
  // Announce only on effective change (Step053): refresh runs on every tick
  // via setAvailable — per-tick callbacks would wipe unrelated status.
  const effective = selection.type ?? (selection.roads ? undefined : null);
  if (effective === selection.announced) return;
  selection.announced = effective;
  if (effective !== undefined) announce(effective);
}

/**
 * Deux sections nommées (2026-12-11). Le Centre garde la tête : c'est le
 * premier geste du village, et la session le retire dès qu'il est debout.
 */
function fillPalette(
  element: HTMLElement,
  buttons: HTMLButtonElement[],
  age: number,
  onToggle: (type: BuildingType) => void,
): void {
  for (const group of PALETTE_GROUPS) {
    element.appendChild(createGroupLabel(group));
    for (const type of group.types) {
      const button = createBuildButton(type, age, onToggle);
      buttons.push(button);
      element.appendChild(button);
    }
  }
}

export function createPalette(callbacks: {
  onBuildTypeSelected(type: BuildingType | null): void;
}): Palette {
  const selection: Selection = { type: null, roads: false, announced: undefined };
  const element = row("nova-row--gap nova-palette");
  const buttons: HTMLButtonElement[] = [];
  const refresh = (): void =>
    paintSelectionState(buttons, roadButton, selection, callbacks.onBuildTypeSelected);
  const roadButton = createRoadButton(1, () => {
    setRoads(!selection.roads);
    refresh();
  });
  const inventory = createInventory(buttons, roadButton, refresh);
  fillPalette(element, buttons, inventory.age(), toggleBuild);
  element.appendChild(roadButton);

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
    setLocked: inventory.setLocked,
    setAge: inventory.setAge,
    setStock: inventory.setStock,
    clearSelection: () => {
      if (selection.type === null) return;
      selection.type = null;
      refresh();
    },
  };
}
