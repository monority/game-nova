import { describe, expect, it } from "vitest";
import { AGE_MILESTONES } from "@/content/progression.js";
import type { MilestoneStatus } from "@/domain/progression/progression.js";
import { firstMoveCopy, gateCopy, promiseCopy } from "@/app/ui/copy/objective.js";

/**
 * The objective banner's words (Step155 lot A). The DOM panel itself has no
 * harness here (vitest runs in node, no jsdom), so this guards the two things a
 * regression would break silently: every shipped age has a promise and a first
 * move, and the gate line counts what the progression panel's rows show.
 */

function status(id: string, done: boolean): MilestoneStatus {
  return { id, label: id, threshold: 1, value: done ? 1 : 0, done };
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
});
