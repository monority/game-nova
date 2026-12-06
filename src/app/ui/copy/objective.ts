import type { MilestoneStatus } from "@/domain/progression/progression.js";

/**
 * Objective copy (Step155 lot A — `docs/game/12-SESSION-CONTRACT.md` §1, §7 P2).
 *
 * The game's whole promise lives in this file so the panel can stay a set of
 * DOM nodes: S1 counts player sentences outside `ui/copy/`, and the objective is
 * the one sentence a new player must read before touching a button.
 *
 * French is the contract's retained default (Q2, 2026-12-04). It is executed
 * here, on the objective only: the rest of the interface still speaks English,
 * and translating it is P3's job — a half-translated screen is a known limit,
 * not an accident.
 */

/** What the age is for, in one line. */
const PROMISES: Record<number, string> = {
  1: "Tiens ta colonie jusqu'à l'Âge de l'Expansion.",
  2: "Fais grandir ton village jusqu'à l'Âge de la Prospérité.",
  3: "Dernier âge : amène ta colonie à la prospérité.",
};

/**
 * The first action that actually matters. Age 1's line is the measured opening
 * (`tools/agent/scenarios/balanced.jsonl`): a farm replaces two gathering huts
 * — nearly the same food for one hand instead of two — and the freed hand works
 * the lumber camp. Without that hand the camp cuts nothing, and the gate cannot
 * be paid in money: Age 1 has no money.
 */
const FIRST_MOVES: Record<number, string> = {
  1: "Premier pas : une ferme, puis repose deux huttes — la main libérée ouvre le camp de bûcherons.",
  2: "Deux parcs par camp tiennent le bois ; l'atelier le transforme en planches.",
  3: "Fais monter les maisons au niveau 3 (6 pierre + 2 outils) et remplis le grenier.",
};

export function objectiveTitleCopy(): string {
  return "Objectif";
}

export function promiseCopy(age: number): string {
  return PROMISES[age] ?? "Tiens ta colonie.";
}

/** Null when the age has no first move of its own (never for a shipped age). */
export function firstMoveCopy(age: number): string | null {
  return FIRST_MOVES[age] ?? null;
}

/**
 * The gate line under the four rows. It says what the door is and what is left,
 * never a number the player cannot act on: `2/4` lives on the rows, this line
 * says whether the age can be left and what waits after it.
 */
export function gateCopy(
  age: number,
  milestones: MilestoneStatus[],
  canAdvance: boolean,
  finalAge: boolean,
): string {
  if (finalAge) return "Âge final — aucun âge après celui-ci.";
  if (canAdvance) return `Porte ouverte — passe à l'âge ${age + 1}.`;
  const remaining = milestones.filter((milestone) => !milestone.done).length;
  if (remaining === 0) return `Porte de l'âge ${age + 1} · tous les jalons sont tenus.`;
  return `Porte de l'âge ${age + 1} · encore ${remaining} jalon${remaining > 1 ? "s" : ""}.`;
}
