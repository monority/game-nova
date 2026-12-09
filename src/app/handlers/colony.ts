import { applyCommand } from "@/domain/simulation/commands.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { refusalLine } from "../refusals.js";
import {
  cannotChangeStateLine,
  cannotRemoveLine,
  cannotRemoveRoadLine,
  mothballedLine,
  placingLine,
  reactivatedLine,
  removedLine,
  roadCellRemovedLine,
} from "../ui/copy/commands.js";
import { refreshStats } from "../session.js";
import { withUi, type HandlerContext } from "./context.js";

/** Placement guidance (Step053 F6): transient pointer context — never
 * announced; the success path overwrites it right after. */
export function selectBuildType(ctx: HandlerContext, type: BuildingType | null): void {
  withUi(ctx, (ui) => {
    ui.setStatus(
      type ? placingLine(BUILDING_DEFINITIONS[type].displayName) : "",
      false,
    );
  });
}

export function removeBuilding(ctx: HandlerContext, id: string): void {
  withUi(ctx, (ui) => {
    const result = applyCommand(ctx.session.state, { kind: "removeBuilding", id });
    ui.setStatus(result.ok ? removedLine() : cannotRemoveLine(refusalLine(result.reason)));
    ctx.session.renderer.update(ctx.session.state);
    refreshStats(ctx.session);
  });
}

export function removeRoadCell(ctx: HandlerContext, cell: string): void {
  withUi(ctx, (ui) => {
    const result = applyCommand(ctx.session.state, { kind: "removeRoads", cells: [cell] });
    ui.setStatus(
      result.ok ? roadCellRemovedLine() : cannotRemoveRoadLine(refusalLine(result.reason)),
    );
    ctx.session.renderer.update(ctx.session.state);
    refreshStats(ctx.session);
  });
}

export function setBuildingActive(ctx: HandlerContext, id: string, active: boolean): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    const result = applyCommand(session.state, { kind: "setBuildingActive", id, active });
    ui.setStatus(
      result.ok
        ? active
          ? reactivatedLine()
          : mothballedLine()
        : cannotChangeStateLine(refusalLine(result.reason)),
    );
    session.renderer.update(session.state);
    refreshStats(session);
    // re-render the inspection panel so the Mothball/Reactivate button flips
    const building = session.state.buildings[id];
    if (building) session.input?.inspectAt(building.x, building.y);
    else ui.showInspection(null);
  });
}
