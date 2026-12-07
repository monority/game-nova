import type { GameSession } from "../session.js";

/** Everything a button handler needs: the running session and the DOM root. */
export interface HandlerContext {
  root: HTMLElement;
  session: GameSession;
}

type SessionUi = NonNullable<GameSession["ui"]>;

/**
 * Runs a handler only when the UI exists.
 *
 * The UI is created WITH the callbacks, so a click can only reach a handler
 * after `session.ui` is assigned — but the record still types it as nullable.
 * That guard used to be copied into thirteen handlers; it is written once here,
 * so a handler reads as the action it performs.
 */
export function withUi(ctx: HandlerContext, run: (ui: SessionUi) => void): void {
  const ui = ctx.session.ui;
  if (ui) run(ui);
}
