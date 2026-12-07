import type { GameState } from "@/domain/simulation/state.js";
import type { Renderer } from "@/renderer/renderer.js";
import type { Ui } from "../ui.js";

/**
 * What the input modules may read (Step163, out of `input.ts`): the state, the
 * renderer, the UI and two facts about playback. Nothing here decides
 * anything — the domain does.
 */
export interface InputContext {
  root: HTMLElement;
  getState(): GameState;
  getRenderer(): Renderer;
  getUi(): Ui;
  refreshStats(): void;
  isPaused(): boolean;
  lastSpeedId(): string;
}

/** The drag state a pointer gesture carries between events. */
export interface PointerState {
  /** Cells of the road being dragged, in the order they were crossed. */
  roadPath: string[];
  roadDragging: boolean;
  /** The click that completes a placement must not fall through to inspection. */
  placed: boolean;
}
