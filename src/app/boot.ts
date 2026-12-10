import { stepSimulation } from "@/domain/simulation/tick.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { evaluateMilestones, canAdvanceAge } from "@/domain/progression/progression.js";
import { createUi } from "./ui.js";
import { haltedLine } from "./ui/copy/session.js";
import type { InitialStateOptions } from "@/domain/simulation/state.js";
import { loadPreferences } from "@/application/persistence/preferences.js";
import { attachInput } from "./input.js";
import { startFixedTimestepLoop, tickIntervalMs } from "./loop.js";
import { attachDiagnostics } from "./diagnostics.js";
import { createCallbacks } from "./callbacks.js";
import { bottomChrome, createSession, refreshStats, type GameSession } from "./session.js";

/**
 * Boot composition root (ADR-001, ADR-002): builds the session, the UI, the
 * input handling, the diagnostics handle and the fixed-timestep loop, and wires
 * them in one readable order. It owns no rule and no callback body — the
 * session (mutable game record) is `session.ts`, the buttons are `callbacks.ts`.
 */
/**
 * Restore UI preferences (Step033): click the real buttons so the tested
 * handlers run (speed state + active markers + overlay + status). Valid saved
 * values win; missing/invalid fall back to the defaults. `lastSpeedId` starts
 * at "1x", so a restored pause keeps Space-resume working.
 */
function restorePreferences(root: HTMLElement): void {
  const preferences = loadPreferences(localStorage);
  root
    .querySelector<HTMLButtonElement>(`button[data-action='speed-${preferences.speedId}']`)
    ?.click();
  root
    .querySelector<HTMLButtonElement>(`button[data-action='overlay-${preferences.overlay}']`)
    ?.click();
}

/** The read-only handle the benches and the console drive the game through. */
function attachGameDiagnostics(session: GameSession): void {
  attachDiagnostics({
    getState: () => session.state,
    stats: () => getColonyStats(session.state, session.flows),
    command: (command: Parameters<typeof applyCommand>[1]) => applyCommand(session.state, command),
    milestones: () => evaluateMilestones(session.state, session.state.age),
    canAdvanceAge: () => canAdvanceAge(session.state),
    perf: () => session.renderer.perfStats(),
    cameraView: () => session.renderer.cameraView(),
    overlay: () => session.renderer.currentOverlay(),
  });
}

/**
 * The fixed-timestep loop (ADR-002): one sim tick per step, then a render and a
 * stats refresh. A thrown phase pauses the game and says why, instead of
 * freezing the frame silently.
 */
function startSessionLoop(session: GameSession): ReturnType<typeof startFixedTimestepLoop> {
  return startFixedTimestepLoop(
    () => {
      stepSimulation(session.state, session.flows);
      session.renderer.update(session.state);
      refreshStats(session);
    },
    () => (session.paused ? Infinity : tickIntervalMs(session.ticksPerSecond)),
    (error) => {
      session.paused = true;
      session.ui?.setStatus(
        haltedLine(error instanceof Error ? error.message : String(error)),
      );
    },
  );
}

export function boot(root: HTMLElement, options: InitialStateOptions = {}): { stop(): void } {
  const session = createSession(root, options);
  const ui = createUi(root, createCallbacks(root, session));
  session.ui = ui;

  // The renderer is created before the UI, so its first fit had no chrome to
  // avoid: re-frame now that the control bar has a measured height.
  session.renderer.frameBoard(bottomChrome(root));
  restorePreferences(ui.root);

  session.input = attachInput({
    root,
    getState: () => session.state,
    getRenderer: () => session.renderer,
    getUi: () => {
      if (!session.ui) throw new Error("NOVA: UI not ready");
      return session.ui;
    },
    refreshStats: () => refreshStats(session),
    isPaused: () => session.paused,
    lastSpeedId: () => session.lastSpeedId,
  });

  const loop = startSessionLoop(session);

  // Boot-time paint (Step028 corrective): palette age gates, stats and
  // progression must be correct from the first frame — without this, a game
  // booted (or paused) at tick 0 showed the raw palette state, e.g. an
  // age-gated entry enabled in Age 1 until the first tick refreshed the UI.
  refreshStats(session);

  // Menu: the opening this game was booted from; the empty board also names its
  // first move, since it has no colony to read.
  ui.setScenario(session.scenario);
  attachGameDiagnostics(session);

  return {
    stop: () => {
      loop.stop();
      session.input?.dispose();
      session.renderer.dispose();
      ui.root.remove();
    },
  };
}
