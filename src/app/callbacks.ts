import {
  loadColony,
  resetSave,
  saveColony,
  selectScenario,
  setSpeed,
} from "./handlers/session.js";
import {
  removeBuilding,
  removeRoadCell,
  selectBuildType,
  setBuildingActive,
  upgradeResidence,
} from "./handlers/colony.js";
import { advanceAge, researchTech } from "./handlers/progression.js";
import {
  changeOverlay,
  clickForecastRow,
  cycleEventsFrequency,
  toggleEvents,
} from "./handlers/view.js";
import type { HandlerContext } from "./handlers/context.js";
import type { GameSession } from "./session.js";
import type { UiCallbacks } from "./ui.js";

/**
 * The interface's callbacks (Step153 split out of `boot.ts`; Step162 split into
 * families): every button the player presses lands here, and every one of them
 * writes through the session.
 *
 * This file is now only the wiring. The behaviour lives in `handlers/`, one
 * module per family — session (speed, save, load, scenario), colony (build,
 * remove, mothball, ladder), progression (research, age) and view (overlay,
 * drill-down, events) — so a handler can be read without the other fifteen.
 */
export function createCallbacks(root: HTMLElement, session: GameSession): UiCallbacks {
  const ctx: HandlerContext = { root, session };

  return {
    onSpeedChanged: (ticksPerSecond, id) => setSpeed(ctx, ticksPerSecond, id),
    onSave: () => saveColony(ctx),
    onLoad: () => loadColony(ctx),
    onResetSave: () => resetSave(ctx),
    onScenarioSelected: (id) => selectScenario(ctx, id),
    onBuildTypeSelected: (type) => selectBuildType(ctx, type),
    onRemoveBuilding: (id) => removeBuilding(ctx, id),
    onRemoveRoadCell: (cell) => removeRoadCell(ctx, cell),
    onSetBuildingActive: (id, active) => setBuildingActive(ctx, id, active),
    onUpgradeResidence: (id) => upgradeResidence(ctx, id),
    onOverlayChanged: (mode) => changeOverlay(ctx, mode),
    onEventsToggled: () => toggleEvents(ctx),
    onEventsFrequencyCycled: () => cycleEventsFrequency(ctx),
    onForecastRowClick: (resource) => clickForecastRow(ctx, resource),
    onResearchTech: (techId) => researchTech(ctx, techId),
    onAdvanceAge: () => advanceAge(ctx),
  };
}
