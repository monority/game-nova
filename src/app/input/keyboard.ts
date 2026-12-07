import type { InputContext } from "./types.js";

/**
 * Keyboard (Step163, out of `input.ts`): Space toggles pause, 1/2/4/8 pick a
 * speed. Both drive the same buttons as the UI, so the highlight cannot drift
 * from the clock.
 */

function clickSpeed(ctx: InputContext, id: string): void {
  ctx.root.querySelector<HTMLButtonElement>(`button[data-action='speed-${id}']`)?.click();
}

export function bindKeyboard(ctx: InputContext): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (event.code === "Space") {
      // native button activation wins — no double-fire with the click handler
      if (target?.tagName === "BUTTON") return;
      event.preventDefault();
      clickSpeed(ctx, ctx.isPaused() ? ctx.lastSpeedId() : "pause");
      return;
    }
    if (["1", "2", "4", "8"].includes(event.key)) clickSpeed(ctx, `${event.key}x`);
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
