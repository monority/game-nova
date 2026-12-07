import { bindKeyboard } from "./input/keyboard.js";
import { bindPointer } from "./input/pointer.js";
import { inspectAt } from "./input/inspect.js";
import type { InputContext, PointerState } from "./input/types.js";

export type { InputContext } from "./input/types.js";

/**
 * Player-intent input: pointer (hover / placement / road-drag / inspection) +
 * keyboard speeds. Owns the listeners and the drag state.
 *
 * Step153 left the CONTENT of an inspection to `inspection.ts`; Step163 left
 * each gesture to `input/` — pointer, keyboard, placement, inspection — so this
 * module only creates the state and returns the two things the rest of the app
 * calls: inspect a cell, and dispose.
 */

export function attachInput(ctx: InputContext): {
  inspectAt(x: number, y: number): void;
  dispose(): void;
} {
  const state: PointerState = { roadPath: [], roadDragging: false, placed: false };
  const unbindPointer = bindPointer(ctx, state);
  const unbindKeyboard = bindKeyboard(ctx);

  return {
    inspectAt: (x: number, y: number) => inspectAt(ctx, x, y),
    dispose: () => {
      unbindPointer();
      unbindKeyboard();
    },
  };
}
