import { row, textButton } from "../../kit.js";
import { CONTROLS_COPY } from "../../copy/controls.js";

/**
 * The events knob (Step047): master toggle + frequency cursor. A sandbox knob,
 * not a decision about the colony — the player view hides the row entirely.
 * Labels are reconciled from game state by `setConfig`.
 */

interface EventsRow {
  row: HTMLDivElement;
  setConfig(enabled: boolean, frequency: string): void;
}

export function createEventsRow(callbacks: {
  onToggled(): void;
  onFrequencyCycled(): void;
}): EventsRow {
  const element = row("nova-row--gap nova-row--mt nova-events-row");
  const toggle = textButton(CONTROLS_COPY.eventsOff, "events-toggle", () => {
    callbacks.onToggled();
  });
  const frequency = textButton(CONTROLS_COPY.frequency("normal"), "events-frequency", () => {
    callbacks.onFrequencyCycled();
  });
  element.append(toggle, frequency);

  // refreshStats runs every tick — only touch the DOM when a label changed.
  function setConfig(enabled: boolean, current: string): void {
    const toggleLabel = enabled ? CONTROLS_COPY.eventsOn : CONTROLS_COPY.eventsOff;
    if (toggle.textContent !== toggleLabel) {
      toggle.textContent = toggleLabel;
      toggle.dataset.active = enabled ? "true" : "false";
    }
    const frequencyLabel = CONTROLS_COPY.frequency(current);
    if (frequency.textContent !== frequencyLabel) frequency.textContent = frequencyLabel;
  }

  return { row: element, setConfig };
}
