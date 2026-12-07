import type { MilestoneStatus } from "@/domain/progression/progression.js";
import { panel } from "./kit.js";
import {
  bilanCopy,
  firstMoveCopy,
  gateCopy,
  objectiveTitleCopy,
  promiseCopy,
  type BilanInfo,
} from "./copy/objective.js";

/**
 * Objective panel (Step155 lot A, `docs/game/12-SESSION-CONTRACT.md` §7 P2):
 * the promise, the first move and the door's state, on the screen the game
 * boots into.
 *
 * The four milestone rows are NOT duplicated here: the progression panel
 * already lists them, is always on screen (both views) and carries the research
 * and advance buttons. One gate has one ledger; this banner says what the age
 * is FOR. That is also why the view switch never hides it — a goal behind a
 * button is not a goal.
 */

export interface ObjectiveInfo extends BilanInfo {
  milestones: MilestoneStatus[];
}

interface ObjectivePanel {
  element: HTMLDivElement;
  update(info: ObjectiveInfo): void;
}

function line(className: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = className;
  return element;
}

export function createObjectivePanel(): ObjectivePanel {
  const { element } = panel("objective");

  const kicker = line("nova-objective-kicker");
  kicker.textContent = objectiveTitleCopy();
  const promise = line("nova-objective-promise");
  const move = line("nova-objective-move");
  const gate = line("nova-objective-gate");
  // End-of-age bilan (Step158 lot C): rendered only while the door is open.
  const bilan = line("nova-objective-bilan");
  bilan.hidden = true;
  element.append(kicker, promise, move, gate, bilan);

  // The promise and the first move are per-age; the gate line moves with the
  // milestones. Cached so a tick that changes nothing writes nothing.
  let lastAge = -1;
  let lastMoveHidden: boolean | null = null;
  let lastGate = "";
  let lastOpen = false;
  let lastBilan: string | null | undefined;

  function update(info: ObjectiveInfo): void {
    if (info.age !== lastAge) {
      lastAge = info.age;
      promise.textContent = promiseCopy(info.age);
      const moveText = firstMoveCopy(info.age);
      move.textContent = moveText ?? "";
    }
    // A first move is advice for an age that is still being played; once the
    // door is open (or the last age has no door), it is noise.
    const moveHidden = firstMoveCopy(info.age) === null || info.canAdvance || info.finalAge;
    if (moveHidden !== lastMoveHidden) {
      lastMoveHidden = moveHidden;
      move.hidden = moveHidden;
    }
    const gateText = gateCopy(info.age, info.milestones, info.canAdvance, info.finalAge);
    if (gateText !== lastGate) {
      lastGate = gateText;
      gate.textContent = gateText;
    }
    if (info.canAdvance !== lastOpen) {
      lastOpen = info.canAdvance;
      gate.classList.toggle("nova-value--ok", info.canAdvance);
    }
    const bilanText = bilanCopy(info);
    if (bilanText !== lastBilan) {
      lastBilan = bilanText;
      bilan.hidden = bilanText === null;
      bilan.textContent = bilanText ?? "";
    }
  }

  return { element, update };
}
