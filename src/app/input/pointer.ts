import { validatePlacement } from "@/domain/building/placement.js";
import { BUILDING_DEFINITIONS, buildingMaterialCost } from "@/content/buildings.js";
import { cellKey } from "@/domain/shared/cells.js";
import { describeCell } from "../inspection.js";
import { refusalLine } from "../refusals.js";
import { cannotPlaceHereLine } from "../ui/copy/commands.js";
import { buildingPriceLabel, placementPreviewLine } from "../ui/copy/buildings.js";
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

function onHover(ctx: InputContext, state: PointerState, event: PointerEvent): void {
  if (event.target !== canvasOf(ctx)) return;
  const renderer = ctx.getRenderer();
  const ui = ctx.getUi();
  const cell = renderer.pickCell(event.clientX, event.clientY);
  if (!cell) {
    renderer.setHover(null, false);
    return;
  }
  if (state.roadDragging) {
    const key = cellKey(cell.x, cell.y);
    if (!state.roadPath.includes(key)) state.roadPath.push(key);
    renderer.setHover(cell, true);
    ui.showTooltip(null);
    return;
  }
  const buildType = ui.activeBuildType();
  if (!buildType && !ui.roadMode()) {
    renderer.setHover(null, false);
    ui.showTooltip(describeCell(ctx.getState(), cell.x, cell.y), event.clientX, event.clientY);
    return;
  }
  if (!buildType) {
    // Road mode: the palette button already carries the price per cell, and
    // the preview below would be about a residence nobody selected.
    renderer.setHover(cell, true);
    ui.showTooltip(null);
    ui.setStatus("");
    return;
  }
  const type = buildType;
  const gameState = ctx.getState();
  const validation = validatePlacement(gameState, type, cell.x, cell.y);
  renderer.setHover(cell, validation.ok);
  // The cursor states the price and, when the cell refuses, the reason: the
  // click is no longer where the player learns what they will pay or why the
  // ground is not theirs. Same validator, same price source as the palette.
  const definition = BUILDING_DEFINITIONS[type];
  const material = buildingMaterialCost(type, gameState.age);
  ui.showTooltip(
    placementPreviewLine(
      definition.displayName,
      buildingPriceLabel({
        money: definition.moneyCost,
        wood: material.wood,
        planks: material.planks,
        stone: definition.stoneCost,
      }),
      validation.ok ? null : refusalLine(validation.reason),
    ),
    event.clientX,
    event.clientY,
  );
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
