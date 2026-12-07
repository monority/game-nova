import type { OverlayMode } from "@/renderer/overlay.js";
import { row, setActive, textButton } from "../../kit.js";
import { OVERLAY_LABEL, OVERLAY_LEGENDS } from "../../copy/controls.js";

/** One toggle per overlay, in reading order; the legend is the hover. */
const OVERLAY_MODES: OverlayMode[] = [
  "none",
  "staffing",
  "causes",
  "deposits",
  "food",
  "water",
  "pollution",
  "population",
  "logistics",
];

export function createOverlayRow(onOverlayChanged: (mode: OverlayMode) => void): HTMLDivElement {
  const element = row("nova-row--gap nova-row--mt");
  for (const mode of OVERLAY_MODES) {
    const button = textButton(OVERLAY_LABEL[mode], `overlay-${mode}`, () => {
      onOverlayChanged(mode);
      setActive(element, button);
    });
    button.classList.add("nova-overlay-btn");
    button.title = OVERLAY_LEGENDS[mode];
    element.appendChild(button);
  }
  return element;
}
