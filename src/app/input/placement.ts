import { applyCommand } from "@/domain/simulation/commands.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { refusalLine } from "../refusals.js";
import { cannotPlaceLine, placedLine, roadRejectedLine } from "../ui/copy/commands.js";
import type { InputContext, PointerState } from "./types.js";

/** Place the selected building on a cell, and say what happened. */
export function placeBuilding(
  ctx: InputContext,
  state: PointerState,
  type: BuildingType,
  x: number,
  y: number,
): void {
  const ui = ctx.getUi();
  const result = applyCommand(ctx.getState(), { kind: "placeBuilding", type, x, y });
  if (result.ok) {
    // Step053 F8/F7: confirm, then clear the selection. Clearing first wipes
    // the "Placing …" guidance through the deselect branch, so the
    // confirmation is the message the player is left with.
    ui.clearBuildSelection();
    ui.setStatus(placedLine(BUILDING_DEFINITIONS[type].displayName));
    state.placed = true; // the matching click event must not inspect
  } else {
    state.placed = false;
    ui.setStatus(cannotPlaceLine(refusalLine(result.reason)));
  }
  ctx.getRenderer().update(ctx.getState());
  ctx.refreshStats();
}

/** Commit the road cells crossed during the drag as one command. */
export function commitRoads(ctx: InputContext, state: PointerState): void {
  if (state.roadPath.length > 0) {
    const result = applyCommand(ctx.getState(), { kind: "placeRoads", cells: state.roadPath });
    ctx.getUi().setStatus(result.ok ? "" : roadRejectedLine(refusalLine(result.reason)));
  }
  state.roadPath = [];
  ctx.getRenderer().update(ctx.getState());
  ctx.refreshStats();
}
