import { initialViewMode, persistViewMode, type ViewMode } from "./viewMode.js";

/**
 * The player/cockpit switch (Step163, out of `ui.ts`). The player screen is the
 * game's interface; the cockpit is the diagnostic surface behind one button.
 * Both panels stay live, so switching costs no rebuild and no state is lost
 * (Step144), and the choice is remembered across visits.
 */

interface ViewTargets {
  stats: HTMLElement;
  player: HTMLElement;
  controls: { setViewMode(mode: ViewMode): void };
}

export function createViewSwitch(targets: ViewTargets): {
  apply(mode: ViewMode): void;
  current(): ViewMode;
} {
  let current = initialViewMode();
  return {
    apply(mode: ViewMode): void {
      current = mode;
      targets.stats.hidden = mode !== "full";
      targets.player.hidden = mode !== "player";
      targets.controls.setViewMode(mode);
      persistViewMode(mode);
    },
    current: () => current,
  };
}
