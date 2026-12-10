import { describe, expect, it } from "vitest";
import { createInitialState } from "@/domain/simulation/state.js";
import { planFoodReserve } from "@/domain/storage/reserve.js";
import { housingCapacity } from "@/domain/population/population.js";
import { growthGroups, planOrder, type GrowthDeps } from "./selfplay.growth.js";
import {
  BENCH_MAPS,
  BUILD_ORDERS,
  playGame,
  SHIPPED_TUNING,
  type BuildEvent,
  type ParkPriority,
} from "./selfplay.governor.js";

/**
 * Step127 — payer le parc avant le second camp.
 *
 * La politique est une décision d'ORDRE, et ce fichier la pin à deux niveaux :
 *
 *  - sur un état construit (`planOrder` + `growthGroups`), où les deux
 *    conditions de la décision sont lues par les mêmes fonctions que la partie ;
 *  - sur la partie courte `far` (posture `shipped`, `spread`, `campCap = 2`,
 *    400 ticks), où l'on pin ce que le joueur FAIT aujourd'hui.
 *
 * Le second niveau a changé de sens le 2026-12-05, et le commentaire de chaque
 * garde dit pourquoi : l'ouverture de pierre pose son second camp au tick 4,
 * payé en bois, alors que la porte du parc exige de l'argent (`money > 200`) et
 * n'ouvre donc qu'à l'âge 2. Le hissage ne peut plus se produire sur cette
 * scène — les deux priorités produisent la même trace, et c'est ce que la garde
 * pin. L'ordre lui-même reste mesuré, au niveau de `planOrder`.
 */

const FAR = BENCH_MAPS.find((m) => m.name === "far")?.config;
if (!FAR) throw new Error("the `far` bench map must exist");

const WINDOW = 400;

function play(parkPriority: ParkPriority, campCap = 2): BuildEvent[] {
  const trace: BuildEvent[] = [];
  playGame({
    stopEarly: false,
    housingCap: 24,
    growthCap: 24,
    config: FAR,
    tickBudget: WINDOW,
    campCap,
    tuning: SHIPPED_TUNING,
    toolPolicy: "guard",
    toolReserveLeadTicks: 3,
    parkPriority,
    // Step128 : le placement du parc reste `first` ici — cette garde mesure
    // l'ordre parc/camp, pas le placement.
    parkPlacement: "first",
    buildTrace: trace,
  });
  // Le tick 0 est la colonie de départ (le parc de Step083) : ce n'est pas une
  // construction du joueur. Tout le reste EST une décision de la partie, y
  // compris les deux camps posés aux ticks 1 et 4 (le filtre `tick > 100`
  // d'avant laissait passer une ouverture qui n'existe plus).
  return trace.filter((e) => e.tick > 0);
}

const camps = (trace: BuildEvent[]) => trace.filter((e) => e.type === "lumberCamp");
const parks = (trace: BuildEvent[]) => trace.filter((e) => e.type === "park");

/** Un état réel où les deux conditions du hissage sont vraies. */
function pendingCampAndPark(): ReturnType<typeof growthGroups> {
  const state = createInitialState({
    seed: "park-hoist",
    width: 16,
    height: 16,
    woodDeposits: [{ x: 5, y: 5, amount: 120 }],
    stoneDeposits: [{ x: 10, y: 10, amount: 60 }],
  });
  state.resources.wood = 20;
  state.pollution = 30;
  const deps: GrowthDeps = {
    // Un seul camp debout, aucun parc : exactement la fenêtre du hissage.
    count: (type) => (type === "lumberCamp" ? 1 : 0),
    build: () => false,
    buildNearDeposit: () => false,
    buildPark: () => false,
    foodGround: () => 0,
  };
  return growthGroups({
    deps,
    state,
    banking: false,
    capNow: 24,
    reserve: planFoodReserve(state),
    campCap: 2,
    // Step167 P5 : hors village, l'eau vise les lits du moment (venu du noyau).
    bedsAhead: housingCapacity(state),
    waterBeds: housingCapacity(state),
  });
}

describe("Step127 park before the second camp", () => {
  it("puts the park just before the industry group when both are pending", () => {
    // The decision, read on a real state: one camp, a second one affordable,
    // and the park gate open (pollution 30 > 25). The parked entry is the
    // hoist; the order of the other five groups does not move.
    const groups = pendingCampAndPark();
    expect(groups.secondCampNext).toBe(true);
    expect(groups.parkGate).toBe(true);
    expect(
      planOrder(BUILD_ORDERS.shipped, {
        parkPriority: "park-before-camp",
        parkGate: groups.parkGate,
        secondCampNext: groups.secondCampNext,
      }),
    ).toEqual(["housing", "farm", "well", "parkHoist", "industry", "park"]);

    // The shipped order is byte-for-byte the five groups: no hoist without the
    // policy, and none when the second camp is not the next project.
    expect(
      planOrder(BUILD_ORDERS.shipped, {
        parkPriority: "shipped",
        parkGate: true,
        secondCampNext: true,
      }),
    ).toEqual(BUILD_ORDERS.shipped);
    expect(
      planOrder(BUILD_ORDERS.shipped, {
        parkPriority: "park-before-camp",
        parkGate: true,
        secondCampNext: false,
      }),
    ).toEqual(BUILD_ORDERS.shipped);
    expect(
      planOrder(BUILD_ORDERS.shipped, {
        parkPriority: "park-before-camp",
        parkGate: false,
        secondCampNext: true,
      }),
    ).toEqual(BUILD_ORDERS.shipped);
  });

  it("has no window on the stone-age opening, and the guard says so", () => {
    // Mesuré (2026-12-09, Step169 : le camp ne coûte plus de bois) : le second
    // camp part au tick 2, gratuit, et la porte du parc exige soit la pollution
    // (vingt-cinq), soit de
    // l'argent (`money > 200`) — qui n'existe qu'à l'âge 2. Sur cette scène le
    // parc arrive donc APRÈS les deux camps (t50 depuis Step167-ter, t51 avant), et le
    // hissage n'a aucune fenêtre : les deux priorités produisent la MÊME trace.
    // La politique est inerte ici, pas cassée ; c'est un fait de la ligne, et
    // le pin le rend visible — si une ouverture future rouvre la fenêtre, cette
    // garde tombe et le hissage se remesure sur une vraie différence.
    const reference = play("shipped");
    const candidate = play("park-before-camp");
    expect(candidate).toEqual(reference);

    expect(camps(reference).map((c) => [c.tick, c.x, c.y, c.deposits])).toEqual([
      [1, 13, 4, ["12,4"]],
      [2, 4, 3, ["3,3"]],
    ]);
    expect(parks(reference).map((p) => p.tick)).toEqual([50, 51]);
    expect(camps(reference)[1]!.tick).toBeLessThan(parks(reference)[0]!.tick);
  });

  it("puts its park next to a wood deposit, asleep until it is finished", () => {
    // The trace reads the LAW at the build tick (`depositRegrows`), and a
    // building under construction is not active: nothing regrows yet, on either
    // park. What the cells do pin is that both parks border a live pile.
    const candidate = play("park-before-camp");
    const built = parks(candidate);
    // Deux parcs sur cette fenêtre depuis que la ligne ouvre l'âge 2 (t50 sur
    // `12,4`, t51 sur `3,3`) : l'argent existe alors, et chaque pile reçoit sa
    // repousse. Le pin garde ce que la scène produit, et le placement lui-même
    // reste mesuré sur un état construit (`park-distinct.test.ts`).
    expect(built.map((p) => [p.tick, p.x, p.y, p.deposits])).toEqual([
      [50, 12, 5, ["12,4"]],
      [51, 3, 4, ["3,3"]],
    ]);
    for (const park of built) expect(park.regrows).toEqual([false]);
    // Le parc borde bien `12,4`, et la pile a encore du bois au moment où il
    // est décidé (`nearestWood` = 1) : c'est la repousse, pas une pile morte,
    // que la colonie achète.
    expect(built[0]!.nearestWood).toBe(1);
  });

  it("never builds a park before the first camp", () => {
    for (const policy of ["shipped", "park-before-camp"] as const) {
      const trace = play(policy);
      const firstCamp = camps(trace)[0]!;
      expect(firstCamp).toMatchObject({ tick: 1, x: 13, y: 4, deposits: ["12,4"] });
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
    // `money` is the treasury read at the START of the tick the building
    // appears in, i.e. before any command of that tick was paid. The camps are
    // bought in the stone age, so they show 0; the parks stand after the door
    // opened at t30 (Step167-bis), so they are paid in money — 579 and 722.
    // The field still earns its place: it is what proves the trace is read on
    // the decision tick and not after the treasury moved.
    const trace = play("park-before-camp");
    const [camp1, camp2] = camps(trace);
    expect(camp1!.money).toBe(0);
    expect(camp2!.money).toBe(0);
    const [first] = parks(trace);
    expect(first!.money).toBe(579);
  });
});
