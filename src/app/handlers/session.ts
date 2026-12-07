import { createInitialState } from "@/domain/simulation/state.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import {
  parseSaveString,
  SAVE_STORAGE_KEY,
  saveToString,
  SaveValidationError,
} from "@/application/persistence/save.js";
import {
  clearSaveSlot,
  coerceSpeedId,
  savePreferences,
} from "@/application/persistence/preferences.js";
import { EMPTY_HINT, refreshStats, swapState } from "../session.js";
import {
  colonyLoadedLine,
  colonySavedLine,
  loadFailedLine,
  loadRejectedLine,
  newGameLine,
  noSavedColonyLine,
  resetFailedLine,
  saveFailedLine,
  saveSlotClearedLine,
} from "../ui/copy/commands.js";
import type { ScenarioId } from "../ui.js";
import { withUi, type HandlerContext } from "./context.js";

/** Mirror the running scenario in the URL, so a reload reopens the same board
 * and the address bar can be shared. Keeps every other parameter. */
function syncScenarioUrl(id: ScenarioId): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id === "empty") url.searchParams.set("empty", "1");
  else url.searchParams.delete("empty");
  window.history.replaceState(null, "", url);
}

/** Speed control: 0 pauses, anything else resumes at that rate and is saved. */
export function setSpeed(ctx: HandlerContext, ticksPerSecond: number, id: string): void {
  const { session } = ctx;
  session.paused = ticksPerSecond === 0;
  if (!session.paused) {
    session.ticksPerSecond = ticksPerSecond;
    session.lastSpeedId = id;
  }
  savePreferences(localStorage, {
    speedId: coerceSpeedId(id),
    overlay: session.overlayMode,
  });
}

export function saveColony(ctx: HandlerContext): void {
  withUi(ctx, (ui) => {
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, saveToString(ctx.session.state));
      ui.setStatus(colonySavedLine());
    } catch (error) {
      ui.setStatus(saveFailedLine(String(error)));
    }
  });
}

export function loadColony(ctx: HandlerContext): void {
  withUi(ctx, (ui) => {
    const text = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!text) {
      ui.setStatus(noSavedColonyLine());
      return;
    }
    try {
      swapState(ctx.root, ctx.session, parseSaveString(text));
      ui.showInspection(null);
      refreshStats(ctx.session);
      ui.setStatus(colonyLoadedLine());
    } catch (error) {
      ui.setStatus(
        error instanceof SaveValidationError
          ? loadRejectedLine(error.message)
          : loadFailedLine(String(error)),
      );
    }
  });
}

export function resetSave(ctx: HandlerContext): void {
  withUi(ctx, (ui) => {
    const result = clearSaveSlot(localStorage, SAVE_STORAGE_KEY);
    ui.setStatus(
      result === "cleared"
        ? saveSlotClearedLine()
        : result === "empty"
          ? noSavedColonyLine()
          : resetFailedLine(),
    );
  });
}

/** Same act as Load: the running colony is replaced, not merged. No
 * confirmation — Save first to keep the colony being left behind. */
export function selectScenario(ctx: HandlerContext, id: ScenarioId): void {
  withUi(ctx, (ui) => {
    const { session } = ctx;
    session.scenario = id;
    swapState(ctx.root, session, createInitialState(SHIPPED_WORLD_CONFIG, { opening: id }));
    syncScenarioUrl(id);
    ui.showInspection(null);
    ui.clearBuildSelection();
    refreshStats(session);
    ui.setStatus(id === "empty" ? EMPTY_HINT : newGameLine());
  });
}
