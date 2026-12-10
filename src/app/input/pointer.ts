import { validatePlacement } from "@/domain/building/placement.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { buildingMaterialCost, buildingStoneCost } from "@/content/prices.js";
import { cellKey } from "@/domain/shared/cells.js";
import { describeCell } from "../inspection.js";
import { refusalLine } from "../refusals.js";
import { cannotPlaceHereLine } from "../ui/copy/commands.js";
import {
  buildingPriceLabel,
  gatheringReachLine,
  placementPreviewLine,
  woodReachLine,
} from "../ui/copy/buildings.js";
import { FOOD_HUT_REACH, foodHutReachCells } from "@/domain/production/gathering.js";
import { LUMBER_CAMP_REACH, lumberCampReachCells } from "@/domain/production/extraction.js";
import { reachSummary } from "@/application/queries/reach.js";
import { inspectAt } from "./inspect.js";
import { commitRoads, placeBuilding } from "./placement.js";
import type { InputContext, PointerState } from "./types.js";

/**
 * Pointer gestures (Step163, out of `input.ts`): hover, placement, road-drag
 * and the click that inspects. The drag state is passed in, so the gestures
 * are independent of the listeners that carry them.
 */

function canvasOf(ctx: InputContext): HTMLCanvasElement | null {
  return ctx.root.querySelector("canvas");
}

/**
 * The grounds a hut would work from this cell (Step167-quater). Shown on the
 * board as reach markers and in the tooltip, so the player never has to place a
 * building to find out what it can reach.
 */
function hutReach(state: ReturnType<InputContext["getState"]>, cell: { x: number; y: number }) {
  const cells = foodHutReachCells(cell.x, cell.y);
  const { grounds, units } = reachSummary(state.foodDeposits, cells);
  return { cells, line: gatheringReachLine(grounds, units, FOOD_HUT_REACH) };
}

/**
 * The timber a camp would work from this cell (Step167-sexies). The reach was
 * only stated in the palette ("gisements adjacents") and nowhere on the board:
 * a player could not see whether the pile they had in mind was in it.
 */
function campReach(state: ReturnType<InputContext["getState"]>, cell: { x: number; y: number }) {
  const cells = lumberCampReachCells(cell.x, cell.y);
  const { grounds, units } = reachSummary(state.woodDeposits, cells);
  return { cells, line: woodReachLine(grounds, units, LUMBER_CAMP_REACH) };
}

function onHover(ctx: InputContext, state: PointerState, event: PointerEvent): void {
  if (event.target !== canvasOf(ctx)) return;
  const renderer = ctx.getRenderer();
  const ui = ctx.getUi();
  const cell = renderer.pickCell(event.clientX, event.clientY);
  if (!cell) {
    renderer.setHover(null, false);
    renderer.setReach(null);
    return;
  }
  if (state.roadDragging) {
    const key = cellKey(cell.x, cell.y);
    if (!state.roadPath.includes(key)) state.roadPath.push(key);
    renderer.setHover(cell, true);
    renderer.setReach(null);
    ui.showTooltip(null);
    return;
  }
  const buildType = ui.activeBuildType();
  if (!buildType && !ui.roadMode()) {
    renderer.setHover(null, false);
    renderer.setReach(null);
    ui.showTooltip(describeCell(ctx.getState(), cell.x, cell.y), event.clientX, event.clientY);
    return;
  }
  if (!buildType) {
    // Road mode: the palette button already carries the price per cell, and
    // the preview below would be about a residence nobody selected.
    renderer.setHover(cell, true);
    renderer.setReach(null);
    ui.showTooltip(null);
    ui.setStatus("");
    return;
  }
  showBuildHover(ctx, ui, renderer, cell, buildType, event);
}

/**
 * The build preview: the cursor states the price and, when the cell refuses,
 * the reason — the click is no longer where the player learns what they will
 * pay or why the ground is not theirs. Same validator, same price source as
 * the palette.
 */
function showBuildHover(
  ctx: InputContext,
  ui: ReturnType<InputContext["getUi"]>,
  renderer: ReturnType<InputContext["getRenderer"]>,
  cell: { x: number; y: number },
  type: BuildingType,
  event: PointerEvent,
): void {
  const gameState = ctx.getState();
  const validation = validatePlacement(gameState, type, cell.x, cell.y);
  renderer.setHover(cell, validation.ok);
  const reach =
    type === "gatheringHut"
      ? hutReach(gameState, cell)
      : type === "lumberCamp"
        ? campReach(gameState, cell)
        : null;
  renderer.setReach(reach ? reach.cells : null);
  const definition = BUILDING_DEFINITIONS[type];
  const material = buildingMaterialCost(type, gameState.age);
  const preview = placementPreviewLine(
    definition.displayName,
    buildingPriceLabel({
      money: definition.moneyCost,
      wood: material.wood,
      planks: material.planks,
      stone: buildingStoneCost(type, gameState.age),
    }),
    validation.ok ? null : refusalLine(validation.reason),
  );
  ui.showTooltip(reach ? `${preview} · ${reach.line}` : preview, event.clientX, event.clientY);
  // hover messages are transient pointer context — never announced
  ui.setStatus(
    validation.ok ? "" : cannotPlaceHereLine(refusalLine(validation.reason)),
    false,
  );
}

function onDown(ctx: InputContext, state: PointerState, event: PointerEvent): void {
  if (event.target !== canvasOf(ctx)) return;
  const ui = ctx.getUi();
  const renderer = ctx.getRenderer();
  const cell = renderer.pickCell(event.clientX, event.clientY);
  if (!cell) return;

  if (ui.roadMode()) {
    state.roadDragging = true;
    state.roadPath = [cellKey(cell.x, cell.y)];
    renderer.setHover(cell, true);
    return;
  }

  const buildType = ui.activeBuildType();
  if (!buildType) {
    inspectAt(ctx, cell.x, cell.y);
    return;
  }
  placeBuilding(ctx, state, buildType, cell.x, cell.y);
}

function onUp(ctx: InputContext, state: PointerState): void {
  if (!state.roadDragging) return;
  state.roadDragging = false;
  commitRoads(ctx, state);
}

function onClickGesture(ctx: InputContext, state: PointerState, event: MouseEvent): void {
  if (event.target !== canvasOf(ctx)) return;
  const ui = ctx.getUi();
  if (state.placed) {
    state.placed = false;
    return;
  }
  if (ui.activeBuildType() || ui.roadMode()) return;
  const cell = ctx.getRenderer().pickCell(event.clientX, event.clientY);
  if (cell) inspectAt(ctx, cell.x, cell.y);
}

export function bindPointer(ctx: InputContext, state: PointerState): () => void {
  const hover = (event: Event): void => onHover(ctx, state, event as PointerEvent);
  const down = (event: Event): void => onDown(ctx, state, event as PointerEvent);
  const up = (): void => onUp(ctx, state);
  const click = (event: Event): void => onClickGesture(ctx, state, event as MouseEvent);
  ctx.root.addEventListener("pointermove", hover);
  ctx.root.addEventListener("pointerdown", down);
  window.addEventListener("pointerup", up);
  ctx.root.addEventListener("click", click);
  return () => {
    ctx.root.removeEventListener("pointermove", hover);
    ctx.root.removeEventListener("pointerdown", down);
    window.removeEventListener("pointerup", up);
    ctx.root.removeEventListener("click", click);
  };
}
