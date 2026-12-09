import { row, setActive, textButton } from "../../kit.js";
import { SCENARIO_COPY } from "../../copy/controls.js";

/**
 * The openings menu (Step163, out of `controlsPanel.ts`): one restart button
 * per scenario, and the marker that says which one is running. Replacing the
 * state is the same act as Load — no confirmation, so Save first to keep the
 * colony you are leaving.
 */

export type ScenarioId = "d2" | "empty" | "village";

interface ScenarioRow {
  row: HTMLDivElement;
  setScenario(id: ScenarioId): void;
}

export function createScenarioRow(onSelect: (id: ScenarioId) => void): ScenarioRow {
  const element = row("nova-row--gap");
  const buttons = new Map<ScenarioId, HTMLButtonElement>();

  function setScenario(id: ScenarioId): void {
    const active = buttons.get(id);
    if (active) setActive(element, active);
  }

  for (const id of ["d2", "empty", "village"] as const) {
    const button = textButton(SCENARIO_COPY[id].label, `scenario-${id}`, () => {
      onSelect(id);
      setScenario(id);
    });
    button.classList.add("nova-scenario-btn");
    button.title = SCENARIO_COPY[id].title;
    buttons.set(id, button);
    element.appendChild(button);
  }

  return { row: element, setScenario };
}
