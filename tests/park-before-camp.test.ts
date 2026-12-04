import { describe, expect, it } from "vitest";
import {
  BENCH_MAPS,
  playGame,
  SHIPPED_TUNING,
  type BuildEvent,
  type ParkPriority,
} from "./selfplay.governor.js";

/**
 * Step127 — payer le parc avant le second camp.
 *
 * Le banc des 183 parties mesure ce que la politique vaut ; ce fichier pin ce
 * qu'elle FAIT, sur une partie courte et connue : `far`, posture `shipped`,
 * `spread`, `campCap = 2`, 400 ticks. Aucune loi du jeu n'est lue ici, aucune
 * n'est modifiée : tout passe par `playGame`, et les seules lectures sont la
 * trace des constructions (`BuildEvent`, Step127) et les cellules des camps.
 */

const FAR = BENCH_MAPS.find((m) => m.name === "far")?.config;
if (!FAR) throw new Error("the `far` bench map must exist");

const WINDOW = 400;

function play(parkPriority: ParkPriority, campCap = 2): BuildEvent[] {
  const trace: BuildEvent[] = [];
  playGame(
    -1,
    false,
    24,
    24,
    false,
    undefined,
    FAR,
    WINDOW,
    campCap,
    4,
    "conditional-wood",
    undefined,
    "never",
    SHIPPED_TUNING,
    "guard",
    3,
    "stock",
    "spread",
    parkPriority,
    // Step128 : le placement du parc reste `first` ici — cette garde mesure
    // l'ordre parc/camp, pas le placement.
    "first",
    trace,
  );
  // The day-0 colony is scanned on the first tick; only the builds this step
  // is about are interesting.
  return trace.filter((e) => e.tick > 100);
}

const camps = (trace: BuildEvent[]) => trace.filter((e) => e.type === "lumberCamp");
const parks = (trace: BuildEvent[]) => trace.filter((e) => e.type === "park");

describe("Step127 park before the second camp", () => {
  it("builds the park earlier and the second camp later on the same cells", () => {
    const reference = play("shipped");
    const candidate = play("park-before-camp");

    // Reference order (Steps032–126): the second camp comes before the park.
    expect(camps(reference).map((c) => c.tick)).toEqual([178, 181]);
    expect(parks(reference)[0]?.tick).toBeGreaterThan(camps(reference)[1]!.tick);

    // Candidate: the same first camp, then the park, then the second camp.
    expect(camps(candidate)[0]).toMatchObject({ tick: 178, x: 13, y: 4 });
    expect(parks(candidate)[0]!.tick).toBeLessThan(camps(candidate)[1]!.tick);
    expect(camps(candidate)[1]!.tick).toBeGreaterThan(camps(reference)[1]!.tick);

    // The second camp still serves the unserved pile: the preference moved the
    // ORDER, not the placement Step125 chose.
    expect(camps(candidate)[1]).toMatchObject({
      x: camps(reference)[1]!.x,
      y: camps(reference)[1]!.y,
      deposits: ["3,3"],
    });
  });

  it("puts the park next to a wood deposit it really regrows", () => {
    const candidate = play("park-before-camp");
    // The first park of the hoist sits on `(12,5)`, the cell `first` spent on a
    // camp in Step124, orthogonal to the 40-unit pile.
    expect(parks(candidate)[0]).toMatchObject({ x: 12, y: 5, deposits: ["12,4"] });
    // At its build tick the park is still under construction, so nothing is
    // regrowing yet — `depositRegrows` reads the law, not the intention.
    expect(parks(candidate)[0]!.regrows).toEqual([false]);
    // The next park does regrow the pile: the trace sees the game's own answer.
    expect(parks(candidate)[1]!.regrows).toContain(true);
    const built = parks(candidate);
    expect(built.length).toBeGreaterThanOrEqual(2);
    for (const park of built) {
      expect(park.nearestWood).toBe(1);
    }
  });

  it("never builds a park before the first camp", () => {
    for (const policy of ["shipped", "park-before-camp"] as const) {
      const trace = play(policy);
      const firstCamp = camps(trace)[0]!;
      expect(firstCamp).toMatchObject({ tick: 178, x: 13, y: 4, deposits: ["12,4"] });
      for (const park of parks(trace)) expect(park.tick).toBeGreaterThan(firstCamp.tick);
    }
  });

  it("changes nothing when there is no second camp to delay", () => {
    // `campCap = 1`: the condition the policy reads (`secondCampNext`) is never
    // true, so the two traces must be identical, field for field.
    expect(play("park-before-camp", 1)).toEqual(play("shipped", 1));
  });

  it("is deterministic across two identical runs", () => {
    expect(play("park-before-camp")).toEqual(play("park-before-camp"));
  });

  it("keeps the trace's own budget reading honest", () => {
    // `money` is the money read at the START of the tick the building appears
    // in, i.e. before any command of that tick was paid. The three hoisted
    // builds therefore show a strictly decreasing budget, and each is above the
    // price the park/camp had to clear.
    const hoisted = play("park-before-camp").slice(0, 3);
    expect(hoisted).toHaveLength(3);
    const [first, second, third] = hoisted as [BuildEvent, BuildEvent, BuildEvent];
    expect(first.money).toBeGreaterThanOrEqual(second.money);
    expect(second.money).toBeGreaterThanOrEqual(third.money);
    // 25 money + 20 reserve for the park, 20 for the camp (Step035's margins).
    expect(second.money).toBeGreaterThanOrEqual(45);
    expect(third.money).toBeGreaterThanOrEqual(20);
  });
});
