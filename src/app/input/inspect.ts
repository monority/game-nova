import { inspectionFor } from "../inspection.js";
import type { InputContext } from "./types.js";

/** Show what a cell says: the panel, and the status line that came with it. */
export function inspectAt(ctx: InputContext, x: number, y: number): void {
  const ui = ctx.getUi();
  const read = inspectionFor(ctx.getState(), x, y);
  if (!read) {
    ui.showInspection(null);
    return;
  }
  ui.setStatus(read.status);
  ui.showInspection(read.info);
}
