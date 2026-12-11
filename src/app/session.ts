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
import { ageLockedTitle, paletteLockLabel, techLockedTitle } from "./ui/copy/buildings.js";
import type { PaletteLock } from "./ui/shared/paletteLock.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import {
  BUILDING_DEFINITIONS,
  buildingsRequiringTech,
  type BuildingType,
} from "@/content/buildings.js";
import { AGE_NAMES } from "@/content/progression.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import type { ScenarioId, Ui } from "./ui.js";
import { PALETTE_TYPES } from "./ui/shared/paletteOrder.js";
import type { TechView } from "./ui/shared/progression/types.js";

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
 * Why each held-back card is held back (Step179): the age first, then the
 * technology. The label is what the card prints, so a tech-locked card says
 * the technology's name instead of an age number that unlocks nothing.
 */
function paletteLocks(types: BuildingType[], state: GameSession["state"]): PaletteLock[] {
  const locks: PaletteLock[] = [];
  for (const type of types) {
    const definition = BUILDING_DEFINITIONS[type];
    const requiredAge = definition.requiredAge ?? 1;
    if (requiredAge > state.age) {
      locks.push({
        type,
        label: paletteLockLabel(requiredAge),
        title: ageLockedTitle(requiredAge),
      });
      continue;
    }
    const techId = definition.requiresTech;
    if (techId === undefined || hasTech(state, techId)) continue;
    const name = TECH_DEFINITIONS[techId]?.displayName ?? techId;
    locks.push({ type, label: name, title: techLockedTitle(name) });
  }
  return locks;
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
  const locks = paletteLocks(palette, state);
  ui.setAvailableBuildings(
    palette.filter((type) => !locks.some((lock) => lock.type === type)),
  );
  ui.setLocked(locks);
}

/**
 * One technology as the panel reads it (Step179): what it costs, whether the
 * current stock covers it, and the effect the panel names. `affordable` never
 * blocks the click — the command stays the judge — it colours the price.
 */
function techView(state: GameSession["state"], tech: (typeof TECH_DEFINITIONS)[string]): TechView {
  return {
    id: tech.id,
    displayName: tech.displayName,
    cost: tech.cost,
    woodCost: tech.woodCost,
    affordable: state.resources.wood >= tech.woodCost && state.resources.money >= tech.cost,
    effect: tech.effect,
    // Le prérequis n'est nommé que s'il manque : `techRequiresLine` disparaît
    // alors au lieu de rester en gris sur la ligne.
    requires:
      tech.requires !== undefined && !hasTech(state, tech.requires)
        ? (TECH_DEFINITIONS[tech.requires]?.displayName ?? tech.requires)
        : null,
    unlocks: buildingsRequiringTech(tech.id).map(
      (type) => BUILDING_DEFINITIONS[type].displayName,
    ),
  };
}

/**
 * The shipped catalogue, split by the age the player stands in: this age's
 * discoveries first, the earlier ages' unread ones folded underneath. A
 * prototype (`shipped: false`) is never offered, and a researched tech never
 * comes back.
 */
function techViews(state: GameSession["state"]): { now: TechView[]; past: TechView[] } {
  const now: TechView[] = [];
  const past: TechView[] = [];
  for (const tech of Object.values(TECH_DEFINITIONS)) {
    if (tech.shipped === false || tech.age > state.age || hasTech(state, tech.id)) continue;
    const view = techView(state, tech);
    if (tech.age === state.age) now.push(view);
    else past.push(view);
  }
  return { now, past };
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
  const techs = techViews(state);
  ui.updateProgression({
    age: state.age,
    ageName: AGE_NAMES[state.age] ?? `Age ${state.age}`,
    milestones,
    canAdvance,
    finalAge,
    techsNow: techs.now,
    techsPast: techs.past,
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
