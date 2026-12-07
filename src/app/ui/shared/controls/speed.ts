import { SPEED_SETTINGS, row, setActive, textButton } from "../../kit.js";

/** The time controls: one button per speed, the last clicked staying active. */
export function createSpeedRow(
  onSpeedChanged: (ticksPerSecond: number, id: string) => void,
): HTMLDivElement {
  const element = row("nova-row--gap nova-row--mt");
  for (const setting of SPEED_SETTINGS) {
    const button = textButton(setting.id, `speed-${setting.id}`, () => {
      onSpeedChanged(setting.ticksPerSecond, setting.id);
      setActive(element, button);
    });
    button.classList.add("nova-speed-btn");
    element.appendChild(button);
  }
  return element;
}
