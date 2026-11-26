import {
  createInitialState,
  type GameState,
  type InitialStateOptions,
} from "@/domain/simulation/state.js";
import { emptyTickFlows, stepSimulation, type TickFlows } from "@/domain/simulation/tick.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { createRenderer, type Renderer } from "@/renderer/renderer.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { getResourceSummaries, getAlerts, getResourceContributors } from "@/application/queries/analysis.js";
import { evaluateMilestones, canAdvanceAge, hasTech } from "@/domain/progression/progression.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { AGE_NAMES } from "@/content/progression.js";
import { createUi, type ScenarioId, type Ui } from "./ui.js";
import { PALETTE_TYPES } from "./ui/kit.js";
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
  loadPreferences,
  savePreferences,
} from "@/application/persistence/preferences.js";
import { attachInput } from "./input.js";
import { refusalLine } from "./refusals.js";
import { nextEventFrequency } from "@/domain/events/events.js";
import { startFixedTimestepLoop, tickIntervalMs } from "./loop.js";
import { attachDiagnostics } from "./diagnostics.js";

/**
 * Boot composition root: owns state, renderer, UI callbacks,
 * refreshStats and the fixed-timestep loop. Simulation rules live
 * in domain; rendering and UI are presentation (ADR-001, ADR-002).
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

/** The empty board has no colony to read, so its first move is named: the kit
 * that was measured to hold (2 colonists, food plateau, water covered). */
const EMPTY_HINT =
  "Empty colony — start: 2 residences, 1 farm, 1 well (each workplace needs a road cell and a worker).";

const DEFAULT_CONFIG = {
  seed: "nova-default",
  width: 24,
  height: 24,
  woodDeposits: [
    { x: 4, y: 4, amount: 60 },
    { x: 18, y: 6, amount: 40 },
  ],
  // Stone became a growth material in Step104 (house upgrades cost 4 then 6),
  // so the shipped map must be able to pay for a colony, not a dozen houses.
  // Measured need for housing 60 at three per house: 20 × (4 + 6) = 200 stone,
  // plus 8 per warehouse. One 50-unit pile supported twelve upgrades and then
  // nothing forever; three 120-unit deposits leave room to build, store and
  // upgrade, while still being finite.
  //
  // Step112 (owner decision 2026-11-26: "les pierres en début de partie doivent
  // être conséquentes"): the piles double to 240 each. The Step111 bench put a
  // number on the wall — the top rung of the ladder is never reached at 360
  // stone (0 of 18 runs, blocked by `insufficientStone` on 2 270 of 2 387
  // ticks) and is reached at 600 (36 beds for a goal of 18). 720 is that
  // measured need plus the margin a colony spends on storage (8 stone per
  // warehouse), and the deposits stay finite on purpose.
  stoneDeposits: [
    { x: 7, y: 18, amount: 240 },
    { x: 17, y: 17, amount: 240 },
    { x: 4, y: 15, amount: 240 },
  ],
};

// Palette unlocks follow building ages (requiredAge on the content entries);
// order comes from the single PALETTE_TYPES source in ui/kit.

export function boot(root: HTMLElement, options: InitialStateOptions = {}): { stop(): void } {
  let state: GameState = createInitialState(DEFAULT_CONFIG, options);
  // Session reading of what the last tick moved (Step067). Presentation data,
  // not state: it is never saved and never feeds the simulation.
  let flows: TickFlows = emptyTickFlows();
  let renderer: Renderer = createRenderer(root, state);
  let ui: Ui | null = null;
  let ticksPerSecond = 2; // 1x
  let paused = false;
  let lastSpeedId = "1x";
  let overlayMode: OverlayMode = "none";
  // The opening the running game was started from (menu reflects it).
  let scenario: ScenarioId = options.opening ?? "d2";

  /** Pixels of chrome the control bar takes at the bottom of the canvas: the
   * camera frames the board into what is left, so the near edge of the map is
   * not parked under it. Measured, not assumed: the bar wraps to five rows. */
  function bottomChrome(): number {
    const rect = root.querySelector<HTMLElement>("#controls")?.getBoundingClientRect();
    if (!rect || rect.height === 0) return 0;
    return Math.max(0, root.clientHeight - rect.top);
  }

  function swapState(next: GameState): void {
    state = next;
    // A loaded colony has not run a tick in this session: its losses are
    // unknown, not zero-by-assumption
    flows = emptyTickFlows();
    renderer.dispose();
    renderer = createRenderer(root, state);
    renderer.frameBoard(bottomChrome());
    // Keep the scene and the UI consistent: a fresh renderer starts with no
    // overlay, while the UI still shows the active one (Step039 fix — the
    // overlay used to silently reset on load).
    renderer.setOverlay(overlayMode);
  }

  function refreshStats(): void {
    if (!ui) return;
    // One assignment per refresh (Step096): the stats and the alert stream read
    // the same verdict, so the two surfaces cannot disagree about a post.
    const staffing = getStaffingOverview(state);
    ui.updateStats(getColonyStats(state, flows, staffing));
    ui.setAvailableBuildings(
      PALETTE_TYPES.filter((t) => (BUILDING_DEFINITIONS[t].requiredAge ?? 1) <= state.age),
    );
    ui.setAgeLocked(
      PALETTE_TYPES.filter((t) => (BUILDING_DEFINITIONS[t].requiredAge ?? 1) > state.age),
    );
    // Tier2: compute the resource summaries once per tick; the forecast
    // and getAlerts share them (was computed twice).
    const summaries = getResourceSummaries(state);
    ui.updateForecast(Object.values(summaries));
    ui.setAlerts(getAlerts(state, summaries, staffing));
    ui.setStartHint(scenario === "empty" && state.population === 0 ? EMPTY_HINT : null);
    ui.setEventsConfig(state.eventsEnabled, state.eventFrequency);
    const milestones = evaluateMilestones(state, state.age);
    ui.updateProgression({
      age: state.age,
      ageName: AGE_NAMES[state.age] ?? `Age ${state.age}`,
      milestones,
      canAdvance: canAdvanceAge(state),
      availableTechs: Object.values(TECH_DEFINITIONS)
        // D1: a prototype outside the shipped catalogue is never offered.
        .filter(
          (t) => t.shipped !== false && t.age <= state.age && !hasTech(state, t.id),
        )
        .map((t) => ({ id: t.id, displayName: t.displayName, cost: t.cost })),
      researchedTechs: [...state.researchedTechs],
    });
  }

  ui = createUi(root, {
    onSpeedChanged: (tps, id) => {
      paused = tps === 0;
      if (!paused) {
        ticksPerSecond = tps;
        lastSpeedId = id;
      }
      savePreferences(localStorage, {
        speedId: coerceSpeedId(id),
        overlay: overlayMode,
      });
    },
    onSave: () => {
      if (!ui) return;
      try {
        localStorage.setItem(SAVE_STORAGE_KEY, saveToString(state));
        ui.setStatus("Colony saved.");
      } catch (error) {
        ui.setStatus(`Save failed: ${String(error)}`);
      }
    },
    onLoad: () => {
      if (!ui) return;
      const text = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!text) {
        ui.setStatus("No saved colony found.");
        return;
      }
      try {
        const loaded = parseSaveString(text);
        swapState(loaded);
        ui.showInspection(null);
        refreshStats();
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
      if (!ui) return;
      // Same act as Load: the running colony is replaced, not merged. No
      // confirmation — Save first to keep the colony being left behind.
      scenario = id;
      swapState(createInitialState(DEFAULT_CONFIG, { opening: id }));
      syncScenarioUrl(id);
      ui.showInspection(null);
      ui.clearBuildSelection();
      refreshStats();
      ui.setStatus(id === "empty" ? EMPTY_HINT : "New game — the shipped day-0 colony.");
    },
    onBuildTypeSelected: (type) => {
      if (!ui) return;
      // Placement guidance (Step053 F6): transient pointer context —
      // never announced; the success path overwrites it right after.
      ui.setStatus(
        type ? `Placing ${BUILDING_DEFINITIONS[type].displayName} — click a free cell` : "",
        false,
      );
    },
    onRemoveBuilding: (id) => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "removeBuilding", id });
      ui.setStatus(result.ok ? "Removed." : `Cannot remove — ${refusalLine(result.reason)}.`);
      renderer.update(state);
      refreshStats();
    },
    onRemoveRoadCell: (cell) => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "removeRoads", cells: [cell] });
      ui.setStatus(result.ok ? "Road cell removed." : `Cannot remove road — ${refusalLine(result.reason)}.`);
      renderer.update(state);
      refreshStats();
    },
    onSetBuildingActive: (id, active) => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "setBuildingActive", id, active });
      ui.setStatus(
        result.ok ? (active ? "Reactivated — takes effect next tick." : "Mothballed — maintenance relief next tick.") : `Cannot change state — ${refusalLine(result.reason)}.`,
      );
      renderer.update(state);
      refreshStats();
      // re-render the inspection panel so the Mothball/Reactivate button flips
      const building = state.buildings[id];
      if (building) input.inspectAt(building.x, building.y);
      else ui.showInspection(null);
    },
    onUpgradeResidence: (id) => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "upgradeResidence", id });
      const level = state.buildings[id]?.level;
      ui.setStatus(
        result.ok
          ? `House upgraded to level ${String(level)} — the new slot admits at the next tick.`
          : `Cannot upgrade — ${refusalLine(result.reason)}.`,
      );
      renderer.update(state);
      refreshStats();
      // the offer, the price and the label all move with the level
      const building = state.buildings[id];
      if (building) input.inspectAt(building.x, building.y);
    },
    onOverlayChanged: (mode) => {
      if (!ui) return;
      overlayMode = mode;
      renderer.setOverlay(mode);
      ui.setStatus(mode === "none" ? "" : `Overlay: ${mode}`);
      savePreferences(localStorage, {
        speedId: coerceSpeedId(lastSpeedId),
        overlay: coerceOverlayMode(mode),
      });
    },
    onForecastRowClick: (resource) => {
      ui?.showDrillDown(getResourceContributors(state, resource));
    },
    onResearchTech: (techId) => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "researchTech", techId });
      ui.setStatus(result.ok ? `Researched ${techId}.` : `Cannot research — ${refusalLine(result.reason)}.`);
      refreshStats();
      renderer.update(state);
    },
    onAdvanceAge: () => {
      if (!ui) return;
      const result = applyCommand(state, { kind: "advanceAge" });
      ui.setStatus(result.ok ? `Welcome to ${AGE_NAMES[state.age] ?? "Age " + state.age}.` : `Cannot advance — ${refusalLine(result.reason)}.`);
      renderer.update(state);
      refreshStats();
    },
    onEventsToggled: () => {
      if (!ui) return;
      const enabled = !state.eventsEnabled;
      const result = applyCommand(state, {
        kind: "configureEvents",
        enabled,
        frequency: state.eventFrequency,
      });
      if (result.ok) {
        ui.setStatus(enabled ? "Events enabled — first event next tick." : "Events disabled.");
      }
      refreshStats();
    },
    onEventsFrequencyCycled: () => {
      if (!ui) return;
      applyCommand(state, {
        kind: "configureEvents",
        enabled: state.eventsEnabled,
        frequency: nextEventFrequency(state.eventFrequency),
      });
      refreshStats();
    },
  });

  // The renderer is created before the UI, so its first fit had no chrome to
  // avoid: re-frame now that the control bar has a measured height.
  renderer.frameBoard(bottomChrome());

  // Restore UI preferences (Step033): click the real buttons so the
  // tested handlers run (speed state + active markers + overlay +
  // status). Valid saved values win; missing/invalid fall back to the
  // defaults above. `lastSpeedId` starts at "1x", so a restored pause
  // keeps Space-resume working.
  {
    const prefs = loadPreferences(localStorage);
    ui?.root
      .querySelector<HTMLButtonElement>(`button[data-action='speed-${prefs.speedId}']`)
      ?.click();
    ui?.root
      .querySelector<HTMLButtonElement>(`button[data-action='overlay-${prefs.overlay}']`)
      ?.click();
  }

  const input = attachInput({
    root,
    getState: () => state,
    getRenderer: () => renderer,
    getUi: () => {
      if (!ui) throw new Error("NOVA: UI not ready");
      return ui;
    },
    refreshStats,
    isPaused: () => paused,
    lastSpeedId: () => lastSpeedId,
  });

  // fixed-timestep loop (ADR-002): one sim tick per step, render + stats refresh
  const loop = startFixedTimestepLoop(
    () => {
      stepSimulation(state, flows);
      renderer.update(state);
      refreshStats();
    },
    () => (paused ? Infinity : tickIntervalMs(ticksPerSecond)),
    (error) => {
      paused = true;
      ui?.setStatus(
        `Simulation halted: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
  );

  // Boot-time paint (Step028 corrective): palette age gates, stats and
  // progression must be correct from the first frame — without this, a
  // game booted (or paused) at tick 0 showed the raw palette state, e.g. an
  // age-gated entry enabled in Age 1 until the first tick refreshed the UI.
  refreshStats();

  // Menu: the opening this game was booted from; the empty board also names
  // its first move, since it has no colony to read.
  ui.setScenario(scenario);

  attachDiagnostics({
    getState: () => state,
    stats: () => getColonyStats(state, flows),
    command: (command: Parameters<typeof applyCommand>[1]) => applyCommand(state, command),
    milestones: () => evaluateMilestones(state, state.age),
    canAdvanceAge: () => canAdvanceAge(state),
    perf: () => renderer.perfStats(),
    cameraView: () => renderer.cameraView(),
    overlay: () => renderer.currentOverlay(),
  });

  const uiRoot = ui.root;
  return {
    stop: () => {
      loop.stop();
      input.dispose();
      renderer.dispose();
      uiRoot.remove();
    },
  };
}
