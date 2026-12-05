import { applyCommand } from "@/domain/simulation/commands.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { AGE_NAMES } from "@/content/progression.js";
import { createInitialState } from "@/domain/simulation/state.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { getResourceContributors } from "@/application/queries/analysis.js";
import {
  parseSaveString,
  SAVE_STORAGE_KEY,
  saveToString,
  SaveValidationError,
} from "@/application/persistence/save.js";
import {
  clearSaveSlot,
  coerceOverlayMode,
  coerceSpeedId,
  savePreferences,
} from "@/application/persistence/preferences.js";
import { nextEventFrequency } from "@/domain/events/events.js";
import { refusalLine } from "./refusals.js";
import { EMPTY_HINT, refreshStats, swapState, type GameSession } from "./session.js";
import type { ScenarioId, UiCallbacks } from "./ui.js";

/**
 * The interface's callbacks (Step153 split out of `boot.ts`): every button the
 * player presses lands here, and every one of them writes through the session.
 * The composition root no longer carries 190 lines of wiring next to its loop.
 */

/** Mirror the running scenario in the URL, so a reload reopens the same board
 * and the address bar can be shared. Keeps every other parameter. */
function syncScenarioUrl(id: ScenarioId): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id === "empty") url.searchParams.set("empty", "1");
  else url.searchParams.delete("empty");
  window.history.replaceState(null, "", url);
}

export function createCallbacks(root: HTMLElement, session: GameSession): UiCallbacks {
  // The UI is created WITH these callbacks, so a user event can only reach them
  // after `session.ui` is assigned — but the record still types it as nullable,
  // hence the one guard per handler.
  const view = (): NonNullable<GameSession["ui"]> | null => session.ui;
  const render = (): void => session.renderer.update(session.state);

  return {
    onSpeedChanged: (tps, id) => {
      session.paused = tps === 0;
      if (!session.paused) {
        session.ticksPerSecond = tps;
        session.lastSpeedId = id;
      }
      savePreferences(localStorage, {
        speedId: coerceSpeedId(id),
        overlay: session.overlayMode,
      });
    },
    onSave: () => {
      const ui = view();
      if (!ui) return;
      try {
        localStorage.setItem(SAVE_STORAGE_KEY, saveToString(session.state));
        ui.setStatus("Colony saved.");
      } catch (error) {
        ui.setStatus(`Save failed: ${String(error)}`);
      }
    },
    onLoad: () => {
      const ui = view();
      if (!ui) return;
      const text = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!text) {
        ui.setStatus("No saved colony found.");
        return;
      }
      try {
        swapState(root, session, parseSaveString(text));
        ui.showInspection(null);
        refreshStats(session);
        ui.setStatus("Colony loaded.");
      } catch (error) {
        ui.setStatus(
          error instanceof SaveValidationError
            ? `Load rejected: ${error.message}`
            : `Load failed: ${String(error)}`,
        );
      }
    },
    onResetSave: () => {
      const ui = view();
      if (!ui) return;
      const result = clearSaveSlot(localStorage, SAVE_STORAGE_KEY);
      ui.setStatus(
        result === "cleared"
          ? "Save slot cleared."
          : result === "empty"
            ? "No saved colony found."
            : "Reset failed: storage unavailable.",
      );
    },
    onScenarioSelected: (id) => {
      const ui = view();
      if (!ui) return;
      // Same act as Load: the running colony is replaced, not merged. No
      // confirmation — Save first to keep the colony being left behind.
      session.scenario = id;
      swapState(root, session, createInitialState(SHIPPED_WORLD_CONFIG, { opening: id }));
      syncScenarioUrl(id);
      ui.showInspection(null);
      ui.clearBuildSelection();
      refreshStats(session);
      ui.setStatus(id === "empty" ? EMPTY_HINT : "New game — the shipped day-0 colony.");
    },
    onBuildTypeSelected: (type) => {
      const ui = view();
      if (!ui) return;
      // Placement guidance (Step053 F6): transient pointer context —
      // never announced; the success path overwrites it right after.
      ui.setStatus(
        type ? `Placing ${BUILDING_DEFINITIONS[type].displayName} — click a free cell` : "",
        false,
      );
    },
    onRemoveBuilding: (id) => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "removeBuilding", id });
      ui.setStatus(result.ok ? "Removed." : `Cannot remove — ${refusalLine(result.reason)}.`);
      render();
      refreshStats(session);
    },
    onRemoveRoadCell: (cell) => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "removeRoads", cells: [cell] });
      ui.setStatus(
        result.ok ? "Road cell removed." : `Cannot remove road — ${refusalLine(result.reason)}.`,
      );
      render();
      refreshStats(session);
    },
    onSetBuildingActive: (id, active) => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "setBuildingActive", id, active });
      ui.setStatus(
        result.ok
          ? active
            ? "Reactivated — takes effect next tick."
            : "Mothballed — maintenance relief next tick."
          : `Cannot change state — ${refusalLine(result.reason)}.`,
      );
      render();
      refreshStats(session);
      // re-render the inspection panel so the Mothball/Reactivate button flips
      const building = session.state.buildings[id];
      if (building) session.input?.inspectAt(building.x, building.y);
      else ui.showInspection(null);
    },
    onUpgradeResidence: (id) => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "upgradeResidence", id });
      const level = session.state.buildings[id]?.level;
      ui.setStatus(
        result.ok
          ? `House upgraded to level ${String(level)} — the new slot admits at the next tick.`
          : `Cannot upgrade — ${refusalLine(result.reason)}.`,
      );
      render();
      refreshStats(session);
      // the offer, the price and the label all move with the level
      const building = session.state.buildings[id];
      if (building) session.input?.inspectAt(building.x, building.y);
    },
    onOverlayChanged: (mode) => {
      const ui = view();
      if (!ui) return;
      session.overlayMode = mode;
      session.renderer.setOverlay(mode);
      ui.setStatus(mode === "none" ? "" : `Overlay: ${mode}`);
      savePreferences(localStorage, {
        speedId: coerceSpeedId(session.lastSpeedId),
        overlay: coerceOverlayMode(mode),
      });
    },
    onForecastRowClick: (resource) => {
      session.ui?.showDrillDown(getResourceContributors(session.state, resource));
    },
    onResearchTech: (techId) => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "researchTech", techId });
      ui.setStatus(
        result.ok ? `Researched ${techId}.` : `Cannot research — ${refusalLine(result.reason)}.`,
      );
      refreshStats(session);
      render();
    },
    onAdvanceAge: () => {
      const ui = view();
      if (!ui) return;
      const result = applyCommand(session.state, { kind: "advanceAge" });
      ui.setStatus(
        result.ok
          ? `Welcome to ${AGE_NAMES[session.state.age] ?? "Age " + session.state.age}.`
          : `Cannot advance — ${refusalLine(result.reason)}.`,
      );
      render();
      refreshStats(session);
    },
    onEventsToggled: () => {
      const ui = view();
      if (!ui) return;
      const enabled = !session.state.eventsEnabled;
      const result = applyCommand(session.state, {
        kind: "configureEvents",
        enabled,
        frequency: session.state.eventFrequency,
      });
      if (result.ok) {
        ui.setStatus(enabled ? "Events enabled — first event next tick." : "Events disabled.");
      }
      refreshStats(session);
    },
    onEventsFrequencyCycled: () => {
      if (!view()) return;
      applyCommand(session.state, {
        kind: "configureEvents",
        enabled: session.state.eventsEnabled,
        frequency: nextEventFrequency(session.state.eventFrequency),
      });
      refreshStats(session);
    },
  };
}
