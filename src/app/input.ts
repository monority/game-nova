import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { validatePlacement } from "@/domain/building/placement.js";
import { cellKey } from "@/domain/shared/cells.js";
import type { Renderer } from "@/renderer/renderer.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { refusalLine } from "./refusals.js";
import { describeCell, inspectionFor } from "./inspection.js";
import type { Ui } from "./ui.js";

/**
 * Player-intent input: pointer (hover / placement / road-drag / inspection) +
 * keyboard speeds. Owns road-drag state and the listeners.
 *
 * Step153 (2026-12-05): the CONTENT of an inspection left for
 * `inspection.ts` — this module wires events and dispatches commands, which is
 * the only thing it ever did. Simulation rules live in domain; here nothing is
 * decided.
 */

interface InputContext {
  root: HTMLElement;
  getState(): GameState;
  getRenderer(): Renderer;
  getUi(): Ui;
  refreshStats(): void;
  isPaused(): boolean;
  lastSpeedId(): string;
}

export function attachInput(ctx: InputContext): {
  inspectAt(x: number, y: number): void;
  dispose(): void;
} {
  let roadPath: string[] = [];
  let roadDragging = false;
  let placedThisInteraction = false;

  function rendererCanvas(): HTMLCanvasElement | null {
    return ctx.root.querySelector("canvas");
  }

  function inspectAt(x: number, y: number): void {
    const ui = ctx.getUi();
    const read = inspectionFor(ctx.getState(), x, y);
    if (!read) {
      ui.showInspection(null);
      return;
    }
    ui.setStatus(read.status);
    ui.showInspection(read.info);
  }

  // keyboard: Space = pause/play toggle, 1/2/4/8 = speeds (drives the same
  // buttons as the UI so the highlight stays in sync)
  function clickSpeed(id: string): void {
    ctx.root
      .querySelector<HTMLButtonElement>(`button[data-action='speed-${id}']`)
      ?.click();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (event.code === "Space") {
      // native button activation wins — no double-fire with the click handler
      if (target?.tagName === "BUTTON") return;
      event.preventDefault();
      clickSpeed(ctx.isPaused() ? ctx.lastSpeedId() : "pause");
      return;
    }
    if (["1", "2", "4", "8"].includes(event.key)) clickSpeed(`${event.key}x`);
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.target !== rendererCanvas()) return;
    const state = ctx.getState();
    const renderer = ctx.getRenderer();
    const ui = ctx.getUi();
    const cell = renderer.pickCell(event.clientX, event.clientY);
    if (!cell) {
      renderer.setHover(null, false);
      return;
    }
    if (roadDragging) {
      const key = cellKey(cell.x, cell.y);
      if (!roadPath.includes(key)) roadPath.push(key);
      renderer.setHover(cell, true);
      ui.showTooltip(null);
      return;
    }
    const buildType = ui.activeBuildType();
    if (!buildType && !ui.roadMode()) {
      renderer.setHover(null, false);
      ui.showTooltip(describeCell(state, cell.x, cell.y), event.clientX, event.clientY);
      return;
    }
    ui.showTooltip(null);
    const validation = validatePlacement(state, buildType ?? "residence", cell.x, cell.y);
    renderer.setHover(cell, validation.ok);
    // hover messages are transient pointer context — never announced
    ui.setStatus(validation.ok ? "" : `Cannot place here — ${refusalLine(validation.reason)}.`, false);
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.target !== rendererCanvas()) return;
    const state = ctx.getState();
    const renderer = ctx.getRenderer();
    const ui = ctx.getUi();
    const cell = renderer.pickCell(event.clientX, event.clientY);
    if (!cell) return;

    if (ui.roadMode()) {
      roadDragging = true;
      roadPath = [cellKey(cell.x, cell.y)];
      renderer.setHover(cell, true);
      return;
    }

    const buildType = ui.activeBuildType();
    if (!buildType) {
      inspectAt(cell.x, cell.y);
      return;
    }
    const result = applyCommand(state, { kind: "placeBuilding", type: buildType, x: cell.x, y: cell.y });
    if (result.ok) {
      // Step053 F8/F7: confirm, then clear the selection. Clearing first wipes
      // the "Placing …" guidance through the deselect branch, so the
      // confirmation is the message the player is left with.
      ui.clearBuildSelection();
      ui.setStatus(`${BUILDING_DEFINITIONS[buildType].displayName} placed.`);
      placedThisInteraction = true; // the matching click event must not inspect
    } else {
      placedThisInteraction = false;
      ui.setStatus(`Cannot place — ${refusalLine(result.reason)}.`);
    }
    renderer.update(state);
    ctx.refreshStats();
  }

  function onPointerUp(): void {
    if (!roadDragging) return;
    roadDragging = false;
    if (roadPath.length > 0) {
      const state = ctx.getState();
      const result = applyCommand(state, { kind: "placeRoads", cells: roadPath });
      ctx.getUi().setStatus(result.ok ? "" : `Road rejected — ${refusalLine(result.reason)}.`);
    }
    roadPath = [];
    ctx.getRenderer().update(ctx.getState());
    ctx.refreshStats();
  }

  function onClick(event: MouseEvent): void {
    if (event.target !== rendererCanvas()) return;
    const ui = ctx.getUi();
    // the click that completes a placement must not fall through to inspection
    if (placedThisInteraction) {
      placedThisInteraction = false;
      return;
    }
    if (ui.activeBuildType() || ui.roadMode()) return;
    const cell = ctx.getRenderer().pickCell(event.clientX, event.clientY);
    if (cell) inspectAt(cell.x, cell.y);
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("pointerup", onPointerUp);
  ctx.root.addEventListener("pointermove", onPointerMove as EventListener);
  ctx.root.addEventListener("pointerdown", onPointerDown as EventListener);
  ctx.root.addEventListener("click", onClick as EventListener);

  return {
    inspectAt,
    dispose: () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerup", onPointerUp);
      ctx.root.removeEventListener("pointermove", onPointerMove as EventListener);
      ctx.root.removeEventListener("pointerdown", onPointerDown as EventListener);
      ctx.root.removeEventListener("click", onClick as EventListener);
    },
  };
}
