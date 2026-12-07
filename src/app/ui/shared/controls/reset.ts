import { textButton } from "../../kit.js";
import { CONTROLS_COPY } from "../../copy/controls.js";

/**
 * The destructive reset, armed by its own label: the first click arms (the
 * armed label IS the confirmation prompt), a second click within the window
 * deletes. Arming expires silently; nothing is ever deleted on arm.
 */

const RESET_ARM_MS = 8000;

export function createResetButton(onReset: () => void): HTMLButtonElement {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function disarm(button: HTMLButtonElement): void {
    armed = false;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    button.textContent = CONTROLS_COPY.reset;
    button.title = "";
  }

  const button = textButton(CONTROLS_COPY.reset, "reset-save", () => {
    if (!armed) {
      armed = true;
      button.textContent = CONTROLS_COPY.resetArmed;
      button.title = CONTROLS_COPY.resetArmedTitle;
      timer = setTimeout(() => disarm(button), RESET_ARM_MS);
      return;
    }
    disarm(button);
    onReset();
  });

  return button;
}
