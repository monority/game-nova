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

interface Door {
  element: HTMLDivElement;
  update(info: ObjectiveInfo): void;
}

/**
 * La jauge de la porte (Step178, lot 3) : la part des jalons tenus. Elle ne dit
 * aucun chiffre que les lignes de l'âge ne disent déjà — elle le dit d'un coup
 * d'œil, et vire au vert quand la porte est ouverte.
 */
function createDoor(): Door {
  const element = line("nova-objective-door");
  const fill = line("nova-objective-door-fill");
  element.appendChild(fill);
  let lastPercent = -1;
  let lastHidden: boolean | null = null;

  function update(info: ObjectiveInfo): void {
    const total = info.milestones.length;
    const done = info.milestones.filter((milestone) => milestone.done).length;
    const percent = total === 0 ? 100 : Math.round((done / total) * 100);
    if (percent !== lastPercent) {
      lastPercent = percent;
      fill.style.width = `${String(percent)}%`;
      fill.dataset.level = percent === 100 ? "ok" : "";
    }
    // Le dernier âge n'a pas de porte du tout : une jauge à 100 % y mentirait.
    const hidden = info.finalAge || total === 0;
    if (hidden !== lastHidden) {
      lastHidden = hidden;
      element.hidden = hidden;
    }
  }

  return { element, update };
}

interface Bilan {
  element: HTMLDivElement;
  update(info: ObjectiveInfo): void;
}

/** Le bilan de fin d'âge (Step158 lot C) : écrit seulement quand il change. */
function createBilan(): Bilan {
  const element = line("nova-objective-bilan");
  element.hidden = true;
  let last: string | null | undefined;

  function update(info: ObjectiveInfo): void {
    const text = bilanCopy(info);
    if (text === last) return;
    last = text;
    element.hidden = text === null;
    element.textContent = text ?? "";
  }

  return { element, update };
}

export function createObjectivePanel(): ObjectivePanel {
  const { element } = panel("objective");

  const kicker = line("nova-objective-kicker");
  kicker.textContent = objectiveTitleCopy();
  const promise = line("nova-objective-promise");
  const move = line("nova-objective-move");
  const gate = line("nova-objective-gate");
  const door = createDoor();
  const bilan = createBilan();
  element.append(kicker, promise, move, gate, door.element, bilan.element);

  // The promise and the first move are per-age; the gate line moves with the
  // milestones. Cached so a tick that changes nothing writes nothing.
  let lastAge = -1;
  let lastMoveHidden: boolean | null = null;
  let lastGate = "";
  let lastOpen = false;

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
    door.update(info);
    bilan.update(info);
  }

  return { element, update };
}
