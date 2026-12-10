import type { GameState, InitialStateOptions } from "@/domain/simulation/state.js";
import { createInitialState } from "@/domain/simulation/state.js";
import { emptyTickFlows, type TickFlows } from "@/domain/simulation/tick.js";
import { createRenderer, type Renderer } from "@/renderer/renderer.js";
import type { OverlayMode } from "@/renderer/overlay.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { getResourceSummaries, getAlerts } from "@/application/queries/analysis.js";
import { evaluateMilestones, canAdvanceAge, hasTech } from "@/domain/progression/progression.js";
import { maxAge } from "@/content/progression.js";
import { emptyOpeningHint, villageOpeningHint } from "./ui/copy/session.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { AGE_NAMES } from "@/content/progression.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import type { ScenarioId, Ui } from "./ui.js";
import { PALETTE_TYPES } from "./ui/kit.js";

/**
 * The running game (Step153 split out of `boot.ts`). Everything that MUTATES
 * while the game runs — state, renderer, UI, speed, overlay, opening — lives in
 * one record, so the composition root (`boot`) and the interface callbacks
 * (`callbacks.ts`) read the same session instead of closing over the same six
 * `let`s from two places. Presentation data only: nothing here is saved and
 * nothing here is a simulation rule (ADR-001).
 */
export interface GameSession {
  state: GameState;
  /** What the last tick moved — session reading, never saved (Step067). */
  flows: TickFlows;
  renderer: Renderer;
  /** Null until `createUi` returns: the callbacks live inside it. */
  ui: Ui | null;
  /** Attached after the UI, so a callback that inspects a cell can wait. */
  input: { inspectAt(x: number, y: number): void; dispose(): void } | null;
  ticksPerSecond: number;
  paused: boolean;
  lastSpeedId: string;
  overlayMode: OverlayMode;
  /** The opening the running game was started from (menu reflects it). */
  scenario: ScenarioId;
}

export function createSession(
  root: HTMLElement,
  options: InitialStateOptions = {},
): GameSession {
  const state = createInitialState(SHIPPED_WORLD_CONFIG, options);
  return {
    state,
    flows: emptyTickFlows(),
    renderer: createRenderer(root, state),
    ui: null,
    input: null,
    ticksPerSecond: 1, // 1x
    paused: false,
    lastSpeedId: "1x",
    overlayMode: "none",
    // Step167 : le village vide est le départ livré (main.ts le passe) ; le
    // défaut du domaine reste `d2` pour les fixtures datées.
    scenario: options.opening ?? "village",
  };
}

/** The empty board has no colony to read, so its first move is named: the kit
 * that was measured to hold (2 colonists, food plateau, water covered). */
export const EMPTY_HINT = emptyOpeningHint();

/** The village start names its first move too — and it is one act: the Center. */
const VILLAGE_HINT = villageOpeningHint();

/** One anchor per colony: the palette offers the Center exactly while none stands. */
function hasColonyCenter(state: GameState): boolean {
  return Object.values(state.buildings).some((b) => b.type === "colonyCenter");
}

/** Pixels of chrome the control bar takes at the bottom of the canvas: the
 * camera frames the board into what is left, so the near edge of the map is
 * not parked under it. Measured, not assumed: the bar wraps to five rows. */
export function bottomChrome(root: HTMLElement): number {
  const rect = root.querySelector<HTMLElement>("#controls")?.getBoundingClientRect();
  if (!rect || rect.height === 0) return 0;
  return Math.max(0, root.clientHeight - rect.top);
}

/**
 * Replace the running colony (load, new game). One place, because three things
 * must move together: the renderer, the camera and the overlay — a fresh
 * renderer starts with no overlay while the UI still shows the active one
 * (Step039: the overlay used to silently reset on load).
 */
export function swapState(root: HTMLElement, session: GameSession, next: GameState): void {
  session.state = next;
  // A loaded colony has not run a tick in this session: its losses are
  // unknown, not zero-by-assumption.
  session.flows = emptyTickFlows();
  session.renderer.dispose();
  session.renderer = createRenderer(root, next);
  session.renderer.frameBoard(bottomChrome(root));
  session.renderer.setOverlay(session.overlayMode);
}

/**
 * The palette follows the age: the current age's price, what it offers, what it
 * holds back, and the anchor hidden from BOTH lists — so it does not read as
 * merely "locked until the next age" — once it stands (Step167).
 */
function refreshPalette(ui: Ui, state: GameSession["state"]): void {
  ui.setAge(state.age);
  const palette = PALETTE_TYPES.filter(
    (t) => t !== "colonyCenter" || !hasColonyCenter(state),
  );
  ui.setAvailableBuildings(
    palette.filter((t) => (BUILDING_DEFINITIONS[t].requiredAge ?? 1) <= state.age),
  );
  ui.setAgeLocked(
    palette.filter((t) => (BUILDING_DEFINITIONS[t].requiredAge ?? 1) > state.age),
  );
}

/**
 * The age door and the tech list, read ONCE and handed to both surfaces: the
 * promise a player sees and the ledger the cockpit keeps can never disagree.
 */
function refreshDoors(ui: Ui, state: GameSession["state"]): void {
  const milestones = evaluateMilestones(state, state.age);
  const canAdvance = canAdvanceAge(state);
  const finalAge = state.age >= maxAge();
  ui.updateObjective({
    age: state.age,
    milestones,
    canAdvance,
    finalAge,
    // End-of-age bilan (Step158 lot C): the same reading for the player's
    // banner; the copy decides to show it only while the door is open.
    tick: state.tick,
    population: state.population,
    ageStartPopulation: state.ageStartPopulation,
    techs: state.researchedTechs.length,
    food: state.resources.food,
  });
  ui.updateProgression({
    age: state.age,
    ageName: AGE_NAMES[state.age] ?? `Age ${state.age}`,
    milestones,
    canAdvance,
    finalAge,
    availableTechs: Object.values(TECH_DEFINITIONS)
      // D1: a prototype outside the shipped catalogue is never offered.
      .filter((t) => t.shipped !== false && t.age <= state.age && !hasTech(state, t.id))
      .map((t) => ({ id: t.id, displayName: t.displayName, cost: t.cost, woodCost: t.woodCost })),
    researchedTechs: [...state.researchedTechs],
  });
}

/**
 * One refresh writes every surface from the same reading (Step096): the stats
 * and the alert stream share the staffing overview, the forecast and the alerts
 * share the resource summaries, so two panels cannot disagree about a post.
 */
export function refreshStats(session: GameSession): void {
  const ui = session.ui;
  if (!ui) return;
  const state = session.state;
  const staffing = getStaffingOverview(state);
  ui.updateStats(getColonyStats(state, session.flows, staffing));
  refreshPalette(ui, state);
  const summaries = getResourceSummaries(state);
  ui.updateForecast(Object.values(summaries));
  ui.setAlerts(getAlerts(state, summaries, staffing));
  ui.setStartHint(
    session.scenario === "village" && !hasColonyCenter(state)
      ? VILLAGE_HINT
      : session.scenario === "empty" && state.population === 0
        ? EMPTY_HINT
        : null,
  );
  ui.setEventsConfig(state.eventsEnabled, state.eventFrequency);
  refreshDoors(ui, state);
}
