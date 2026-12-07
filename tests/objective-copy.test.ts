import { describe, expect, it } from "vitest";
import { AGE_MILESTONES } from "@/content/progression.js";
import type { MilestoneStatus } from "@/domain/progression/progression.js";
import {
  bilanCopy,
  firstMoveCopy,
  gateCopy,
  promiseCopy,
  type BilanInfo,
} from "@/app/ui/copy/objective.js";

/**
 * The objective banner's words (Step155 lot A). The DOM panel itself has no
 * harness here (vitest runs in node, no jsdom), so this guards the two things a
 * regression would break silently: every shipped age has a promise and a first
 * move, and the gate line counts what the progression panel's rows show.
 */

function status(id: string, done: boolean): MilestoneStatus {
  return { id, label: id, threshold: 1, value: done ? 1 : 0, done };
}

function bilan(overrides: Partial<BilanInfo> = {}): BilanInfo {
  return {
    age: 1,
    tick: 37,
    population: 14,
    ageStartPopulation: 10,
    techs: 2,
    food: 100,
    canAdvance: true,
    finalAge: false,
    ...overrides,
  };
}

describe("objective copy", () => {
  it("names every shipped age's promise and first move in French", () => {
    const ages = Object.keys(AGE_MILESTONES).map(Number);
    // Pinned so the loop cannot pass by iterating nothing (audit R5).
    expect(ages).toHaveLength(3);
    for (const age of ages) {
      expect(promiseCopy(age), `age ${age} has no promise`).not.toBe("Tiens ta colonie.");
      expect(firstMoveCopy(age), `age ${age} has no first move`).not.toBeNull();
    }
    expect(promiseCopy(1)).toContain("Âge de l'Expansion");
    expect(firstMoveCopy(1)).toContain("camp");
  });

  it("counts the milestones still missing, then announces the open door", () => {
    const half = [status("pop14", true), status("bld24", false), status("food100", false), status("tech2", true)];
    expect(gateCopy(1, half, false, false)).toBe("Porte de l'âge 2 · encore 2 jalons.");
    expect(gateCopy(1, [status("pop14", false)], false, false)).toBe("Porte de l'âge 2 · encore 1 jalon.");
    expect(gateCopy(3, half, false, true)).toBe("Âge final — aucun âge après celui-ci.");
    expect(gateCopy(1, half.map(({ id }) => status(id, true)), true, false)).toBe(
      "Porte ouverte — passe à l'âge 2.",
    );
  });

  it("reads the contract's promise as a bilan when the door opens", () => {
    // docs/game/12-SESSION-CONTRACT.md §1: "every colonist they started with".
    // The measured line: 14 colonists at the gate, all ten starting ones kept.
    expect(bilanCopy(bilan())).toBe(
      "Bilan de l'âge 1 — tick 37 · 10/10 colons gardés · 2 technologies · 100 nourritures",
    );
    // A colonist who left is stated as a loss, not swallowed by the total.
    expect(bilanCopy(bilan({ population: 8 }))).toContain("8/10 colons gardés");
    // An age that began empty has no baseline: it counts what it has.
    expect(bilanCopy(bilan({ ageStartPopulation: 0, population: 2, techs: 0, food: 60 }))).toBe(
      "Bilan de l'âge 1 — tick 37 · 2 colons · 0 technologie · 60 nourritures",
    );
    // French plural only above one.
    expect(bilanCopy(bilan({ techs: 1, food: 1 }))).toContain("1 technologie · 1 nourriture");
  });

  it("shows no bilan while the door is shut, nor in the last age", () => {
    expect(bilanCopy(bilan({ canAdvance: false }))).toBeNull();
    expect(bilanCopy(bilan({ age: 3, canAdvance: true, finalAge: true }))).toBeNull();
  });
});
