import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import {
  WEAR_INTERVAL_TICKS,
  WEAR_START_AGE,
  TOOLS_PER_WORKSHOP_BATCH,
  toolReserveTarget,
} from "@/domain/building/tools.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { cellKey } from "@/domain/shared/cells.js";
import { mustOk, stockedState, stripToAnchor } from "./helpers.js";
import {
  LAYERED_RESIDENCE,
  LAYERED_TUNING,
  SHIPPED_BENCH_CONFIG,
  SHIPPED_TUNING,
  TOOL_RESERVE_LEAD_TICKS,
  manageMothballs,
  playGame,
  readToolReserve,
  upgradeCheapestResidence,
} from "./selfplay.governor.js";

/**
 * Step120 — the governed player reads the coming tool bill.
 *
 * The bill is the game's law and it is unchanged: one tool per active, staffed
 * workplace every `WEAR_INTERVAL_TICKS`, charged at the START of the tick, and a
 * post that cannot pay rests that tick (D7). These tests pin only what the
 * HARNESS does with the same facts the panel prints: when it refuses to let a
 * workshop fall asleep, when it refuses to buy the level-3 rung, and that both
 * refusals lift by themselves once the reserve covers the bill again.
 *
 * Nothing here is a game rule — `tests/wear.test.ts` still owns the law.
 */

const CONFIG = {
  seed: "governor-tools",
  width: 16,
  height: 16,
  woodDeposits: [],
  stoneDeposits: [],
};

/** The documented deposit-free fixture: `types` staffed workplaces, Age 3. */
function colony(types: Array<"farm" | "well" | "workshop">, tools: number): GameState {
  const state = stockedState(CONFIG);
  stripToAnchor(state);
  state.wearEnabled = true;
  state.age = WEAR_START_AGE;
  state.resources.tools = tools;
  state.resources.money = 1000;
  // Since Step151 the buildings of Age 1 are paid in TIMBER, so the fixture has
  // to carry what it builds: ten farms (3 each) and four workshops (6 each) is
  // 54 wood, where money used to be the price.
  state.resources.wood = 60;
  state.resources.food = 200;
  state.resources.water = 200;
  state.population = types.length + 2;
  // Row 10: the seed's rocks sit in the upper rows, and `conditional-wood`
  // only staffs a workshop with a batch of wood in hand — which is why the
  // fixture stocks wood before the first tick.
  types.forEach((type, i) => {
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(2 + i, 9)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type, x: 2 + i, y: 10 }));
  });
  stepTicks(state, 2);
  return state;
}

function workshopIn(state: GameState): GameState["buildings"][string] {
  const shop = Object.values(state.buildings).find((b) => b.type === "workshop");
  if (!shop) throw new Error("missing workshop");
  return shop;
}

/** Put the clock `eta` ticks before the next charge. */
function billIn(state: GameState, eta: number): void {
  state.tick = WEAR_INTERVAL_TICKS - eta;
}

describe("reading the bill before it lands (Step120)", () => {
  it("reads the size from the law, at every stock level", () => {
    const state = colony(["farm", "workshop"], 5);
    // The bill's size is the same number the panel prints: no second recipe.
    expect(toolReserveTarget(state)).toBe(2);
    const stats = getColonyStats(state);
    expect(readToolReserve(state).bill).toBe(stats.toolBill);

    state.resources.tools = 0;
    expect(readToolReserve(state).short).toBe(2);
    expect(readToolReserve(state).short).toBe(getColonyStats(state).toolBillShort);
    state.resources.tools = 1;
    expect(readToolReserve(state).short).toBe(1);
    // Covered: no gap, so nothing is urgent whatever the deadline.
    state.resources.tools = 2;
    billIn(state, 1);
    expect(readToolReserve(state).short).toBe(0);
    expect(readToolReserve(state).urgent).toBe(false);
  });

  it("calls a bill urgent only inside the lead window", () => {
    const state = colony(["farm", "workshop"], 0);
    billIn(state, TOOL_RESERVE_LEAD_TICKS);
    expect(readToolReserve(state).eta).toBe(TOOL_RESERVE_LEAD_TICKS);
    expect(readToolReserve(state).urgent).toBe(true);

    billIn(state, TOOL_RESERVE_LEAD_TICKS + 1);
    expect(readToolReserve(state).eta).toBe(TOOL_RESERVE_LEAD_TICKS + 1);
    expect(readToolReserve(state).urgent).toBe(false);
  });

  it("takes the anticipation window as a parameter, defaulting to the shipped 3", () => {
    // Step122: the window is an argument of the READING. Nothing else about the
    // guard moves, and the default is the Step120 value, so a caller that does
    // not ask for a window cannot measure a different colony.
    const state = colony(["farm", "workshop"], 0);
    billIn(state, 5);
    expect(readToolReserve(state).eta).toBe(5);
    expect(readToolReserve(state).urgent).toBe(false);
    expect(readToolReserve(state, TOOL_RESERVE_LEAD_TICKS).urgent).toBe(false);
    expect(readToolReserve(state, 4).urgent).toBe(false);
    expect(readToolReserve(state, 6).urgent).toBe(true);
    // A shorter window is just as explicit: 5 ticks is outside 2, 3 and 4.
    billIn(state, 4);
    expect(readToolReserve(state, 4).urgent).toBe(true);
    expect(readToolReserve(state, 3).urgent).toBe(false);
  });

  it("leaves a distant bill alone even when the stock is short", () => {
    const state = colony(["farm", "workshop"], 0);
    billIn(state, WEAR_INTERVAL_TICKS - 1);
    const read = readToolReserve(state);
    expect(read.short).toBe(2);
    expect(read.urgent).toBe(false);
    // Not a fabrication either: the gap is real and stays announced.
    expect(getColonyStats(state).toolBillShort).toBe(2);
  });

  it("measures the workshops' real capacity, and caps it by the gap", () => {
    const state = colony(["farm", "workshop", "workshop"], 0);
    billIn(state, 2);
    state.resources.wood = 40;
    // Two staffed workshops, four tools per batch: eight, capped by the gap.
    expect(readToolReserve(state).capacity).toBe(3);
    state.resources.tools = 1;
    expect(readToolReserve(state).capacity).toBe(2);
    // No wood, no batch: the capacity is the game's, not a hope.
    state.resources.wood = 0;
    expect(readToolReserve(state).capacity).toBe(0);
  });

  it("reports no capacity at all when no workshop can run", () => {
    const state = colony(["farm", "well"], 0);
    billIn(state, 1);
    const read = readToolReserve(state);
    expect(read.bill).toBe(2);
    expect(read.short).toBe(2);
    expect(read.capacity).toBe(0);
    // Still urgent: the deadline is what the player must act on, even when the
    // only answer left is to build a workshop.
    expect(read.urgent).toBe(true);
  });

  it("does not mutate the state it reads", () => {
    const state = colony(["farm", "workshop"], 0);
    billIn(state, 2);
    const before = JSON.stringify(state);
    readToolReserve(state);
    manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(JSON.stringify({ ...state, buildings: state.buildings })).not.toBe("");
    // manageMothballs issues commands (that is its job); the READING does not.
    const fresh = colony(["farm", "workshop"], 1);
    const snapshot = JSON.stringify(fresh);
    readToolReserve(fresh);
    expect(JSON.stringify(fresh)).toBe(snapshot);
    expect(before.length).toBeGreaterThan(0);
  });
});

describe("the workshop guard (Step120)", () => {
  it("keeps the tool source awake when the shipped band would rest it", () => {
    const state = colony(["farm", "well", "workshop"], 0);
    state.resources.water = 0; // the cistern below the population
    state.resources.wood = 40;
    billIn(state, 2);
    expect(readToolReserve(state).urgent).toBe(true);

    // Shipped player: the water band rests every workshop.
    const shipped = structuredClone(state);
    manageMothballs(shipped, SHIPPED_TUNING, "shipped");
    expect(workshopIn(shipped).active).toBe(false);

    // Candidate: the bill is close and the gap is real — the workshop stays up.
    manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(workshopIn(state).active).toBe(true);
  });

  it("wakes only what the wood can feed, never past it", () => {
    const state = colony(["farm", "well", "workshop", "workshop"], 0);
    state.resources.water = 0;
    state.resources.wood = 40;
    billIn(state, 2);
    for (const shop of Object.values(state.buildings)) {
      if (shop.type === "workshop") shop.active = false;
    }
    manageMothballs(state, SHIPPED_TUNING, "guard");
    const awake = Object.values(state.buildings).filter(
      (b) => b.type === "workshop" && b.active,
    ).length;
    // The gap is 4 posts, so one batch is enough — two awake shops would owe a
    // second tool for nothing.
    expect(awake).toBe(1);

    // With no wood at all, nothing is woken: a workshop that cannot transform
    // still owes its tool.
    const dry = colony(["farm", "well", "workshop"], 0);
    dry.resources.water = 0;
    dry.resources.wood = 0;
    billIn(dry, 2);
    for (const shop of Object.values(dry.buildings)) {
      if (shop.type === "workshop") shop.active = false;
    }
    manageMothballs(dry, SHIPPED_TUNING, "guard");
    expect(workshopIn(dry).active).toBe(false);
  });

  it("counts the activations it performed, and none for the other policies", () => {
    const fresh = (): GameState => {
      const s = colony(["farm", "well", "workshop", "workshop"], 0);
      s.resources.water = 0;
      s.resources.wood = 40;
      billIn(s, 2);
      for (const shop of Object.values(s.buildings)) {
        if (shop.type === "workshop") shop.active = false;
      }
      return s;
    };
    // Step121 : la politique est EXERCÉE, pas seulement passée.
    // Step123 : le rapport porte aussi la décision du plafond bois, donc on
    // épingle les deux champs de la garde et pas la forme entière du rapport.
    expect(manageMothballs(fresh(), SHIPPED_TUNING, "guard")).toMatchObject({
      guardUrgent: true,
      guardWoken: 1,
    });
    // The shipped player and the deferral-only variant never wake a workshop
    // for the bill: their report is the zero a measured pass must not mistake
    // for an exercised guard.
    for (const policy of ["shipped", "rungOnly"] as const) {
      const read = manageMothballs(fresh(), SHIPPED_TUNING, policy);
      expect(read.guardUrgent).toBe(false);
      expect(read.guardWoken).toBe(0);
    }
    // A covered reserve leaves the guard with nothing to do even when on.
    const covered = colony(["farm", "well", "workshop"], TOOLS_PER_WORKSHOP_BATCH);
    covered.resources.water = 0;
    covered.resources.wood = 40;
    billIn(covered, 2);
    const read = manageMothballs(covered, SHIPPED_TUNING, "guard");
    expect(read.guardUrgent).toBe(false);
    expect(read.guardWoken).toBe(0);
  });

  it("lets the water band rest the workshops again once the reserve is full", () => {
    const state = colony(["farm", "well", "workshop"], TOOLS_PER_WORKSHOP_BATCH);
    state.resources.water = 0;
    state.resources.wood = 40;
    billIn(state, 2);
    expect(readToolReserve(state).short).toBe(0);
    expect(readToolReserve(state).urgent).toBe(false);
    manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(workshopIn(state).active).toBe(false);
  });

  it("is inert during the two ages below the bill", () => {
    const state = colony(["farm", "well", "workshop"], 0);
    state.age = WEAR_START_AGE - 1;
    state.resources.water = 0;
    state.resources.wood = 40;
    billIn(state, 2);
    expect(readToolReserve(state).bill).toBe(0);
    const candidate = structuredClone(state);
    const shipped = structuredClone(state);
    manageMothballs(candidate, SHIPPED_TUNING, "guard");
    manageMothballs(shipped, SHIPPED_TUNING, "shipped");
    const flags = (s: GameState) =>
      Object.values(s.buildings).map((b) => `${b.id}:${b.active}`).join(",");
    expect(flags(candidate)).toBe(flags(shipped));
  });
});

describe("the secondary spend (Step120)", () => {
  /** A level-2 house in an Age-3 colony, one rung from the tools rung. */
  function withHouse(tools: number): GameState {
    const state = colony(["farm", "workshop"], tools);
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(8, 9)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: 8, y: 10 }));
    stepTicks(state, 2);
    const house = Object.values(state.buildings).find((b) => b.type === "residence");
    if (!house) throw new Error("missing house");
    house.level = 2; // the stone rung, already paid for by the fixture
    return state;
  }

  it("defers the tools rung while it would break the coming bill", () => {
    const state = withHouse(2); // exactly the bill: farm + workshop
    billIn(state, 4);
    expect(readToolReserve(state).bill).toBe(2);
    // The shipped player buys it regardless — the baseline is untouched.
    const shipped = structuredClone(state);
    expect(upgradeCheapestResidence(shipped, false, false)).toBe(true);
    expect(shipped.resources.tools).toBe(0);

    // The candidate refuses: two tools out of a stock of two would leave the
    // bill unpaid and rest two posts.
    expect(upgradeCheapestResidence(state, false, true)).toBe(false);
    expect(state.resources.tools).toBe(2);
  });

  it("buys it again as soon as the stock covers the bill", () => {
    const state = withHouse(4); // bill 2, rung 2: 4 - 2 = 2 still covers it
    billIn(state, 4);
    expect(upgradeCheapestResidence(state, false, true)).toBe(true);
    const house = Object.values(state.buildings).find((b) => b.type === "residence");
    expect(house?.level).toBe(3);
    expect(state.resources.tools).toBe(2);
  });
});

describe("when not every post can be protected (Step120)", () => {
  it("still obeys the law's rest set and invents nothing", () => {
    const state = colony(
      ["farm", "farm", "farm", "farm", "farm", "farm", "farm", "farm", "farm", "workshop"],
      1,
    );
    billIn(state, 1);
    const read = readToolReserve(state);
    expect(read.bill).toBe(10);
    expect(read.short).toBe(9);
    // One workshop can add four tools a tick, not nine: the gap cannot be
    // closed, and the read says so instead of pretending.
    expect(read.capacity).toBeLessThan(read.short);
    expect(read.urgent).toBe(true);

    const stockBefore = state.resources.tools;
    manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(state.resources.tools).toBe(stockBefore); // no free tools

    // What the charge will actually ask for, read after the player's own rest
    // decisions (the food reserve may have rested farms).
    const chargeable = toolReserveTarget(state);
    expect(chargeable).toBeGreaterThan(1);
    stepTicks(state, 1);
    expect(state.tick).toBe(WEAR_INTERVAL_TICKS);
    // The rest set is the law's (canonical order, one tool per post): every
    // chargeable post but the one the single stock tool paid for.
    expect(Object.keys(state.restingWorkplaces)).toHaveLength(chargeable - 1);
  });
});

/**
 * Step123 — le plafond de réveil `floor(wood / 2)`.
 *
 * Ce que ces tests épinglent est la DÉCISION du harnais, pas la loi :
 * `producePlanks` continue de nourrir `floor(wood / 2)` ateliers quoi qu'il
 * arrive. Le défaut (`stock`) doit rester exactement Step120, et les deux
 * variantes doivent être nommées et lisibles dans le rapport de la décision.
 */
describe("the wood wake-up cap (Step123)", () => {
  /** Une facture proche, un déficit de quatre ateliers, trois bois en stock. */
  const shortOfWood = (): GameState => {
    // Ten farms keep the bill large (the bill counts STAFFED ACTIVE posts, so
    // resting a shop would shrink the very gap being tested). Two of the four
    // workshops are asleep: the guard can really wake them.
    const state = colony(
      [
        "farm", "farm", "farm", "farm", "farm",
        "farm", "farm", "farm", "farm", "farm",
        "workshop", "workshop", "workshop", "workshop",
      ],
      0,
    );
    billIn(state, 1);
    const shops = Object.values(state.buildings)
      .filter((b) => b.type === "workshop")
      .sort((a, b) => a.x - b.x);
    for (const shop of shops.slice(2)) {
      mustOk(applyCommand(state, { kind: "setBuildingActive", id: shop.id, active: false }));
    }
    state.resources.wood = 3; // floor(3 / 2) = 1 atelier nourri
    return state;
  };

  it("bounds the wake by the stock by default, and reports it", () => {
    const state = shortOfWood();
    // The demand is the law's: the gap, in batches, capped by the shops there.
    const gap = Math.min(
      4,
      Math.ceil(readToolReserve(state).short / TOOLS_PER_WORKSHOP_BATCH),
    );
    expect(gap).toBeGreaterThan(1);
    const report = manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(report.guardUrgent).toBe(true);
    expect(report.guardGapShops).toBe(gap);
    expect(report.guardWoodCapShops).toBe(1);
    expect(report.guardNeeded).toBe(1);
    expect(report.guardCapBinding).toBe(true);
    expect(report.guardPrevented).toBe(gap - 1);
    expect(report.guardWoodWakeCap).toBe("stock");
    // Two shops are already awake, so the single batch the stock can feed adds
    // nothing: the guard wakes nobody and says why.
    expect(report.guardWoken).toBe(0);
  });

  it("cannot bind when the wood already covers the gap", () => {
    const state = shortOfWood();
    const gap = Math.min(
      4,
      Math.ceil(readToolReserve(state).short / TOOLS_PER_WORKSHOP_BATCH),
    );
    state.resources.wood = 8; // four batches, i.e. more than the demand
    const report = manageMothballs(state, SHIPPED_TUNING, "guard");
    expect(report.guardGapShops).toBe(gap);
    expect(report.guardWoodCapShops).toBeGreaterThanOrEqual(gap);
    expect(report.guardNeeded).toBe(gap);
    expect(report.guardCapBinding).toBe(false);
    expect(report.guardPrevented).toBe(0);
  });

  it("reproduces the stock bound for `projected` when nothing can cut", () => {
    // No camp and no deposit in this fixture: the projected budget IS the
    // stock, so the variant must be indistinguishable from the default here.
    const state = shortOfWood();
    const report = manageMothballs(state, SHIPPED_TUNING, "guard", 3, "projected");
    expect(report.guardWoodCapShops).toBe(1);
    expect(report.guardNeeded).toBe(1);
    expect(report.guardWoodWakeCap).toBe("projected");
  });

  it("drops the bound for the `gap` ablation, never inventing a workshop", () => {
    const state = shortOfWood();
    const before = Object.values(state.buildings).filter((b) => b.type === "workshop").length;
    const state2 = shortOfWood();
    const gap = Math.min(
      4,
      Math.ceil(readToolReserve(state2).short / TOOLS_PER_WORKSHOP_BATCH),
    );
    const report = manageMothballs(state2, SHIPPED_TUNING, "guard", 3, "gap");
    expect(report.guardWoodCapShops).toBe(gap);
    expect(report.guardNeeded).toBe(gap);
    expect(report.guardCapBinding).toBe(false);
    expect(report.guardPrevented).toBe(0);
    // The two sleeping shops are woken, up to the demand — and no further.
    expect(report.guardWoken).toBe(gap - 2);
    expect(
      Object.values(state2.buildings).filter((b) => b.type === "workshop").length,
    ).toBe(before);
    // The wood is still the game's: waking more does not create one unit of it.
    expect(state2.resources.wood).toBe(3);
  });
});

describe("determinism (Step120)", () => {
  it("same seed, same policy, same decisions and same colony", () => {
    const run = () =>
      playGame({
        stopEarly: false,
        housingCap: 14,
        growthCap: 24,
        config: SHIPPED_BENCH_CONFIG,
        tickBudget: 600,
        residencePolicy: LAYERED_RESIDENCE,
        tuning: LAYERED_TUNING,
        toolPolicy: "guard",
      });
    const a = run();
    const b = run();
    expect(a.state.age).toBe(3); // the bill exists in this window
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.traj).toEqual(b.traj);
    expect(a.phases).toEqual(b.phases);
  });

  it("uses a 3-tick window by default and reports the one it was given", () => {
    // Step122: "configured" is not "exercised" — the window read back from the
    // run is the argument the guard really received.
    const run = (lead?: number) =>
      playGame({
        stopEarly: false,
        housingCap: 14,
        growthCap: 24,
        config: SHIPPED_BENCH_CONFIG,
        tickBudget: 400,
        residencePolicy: LAYERED_RESIDENCE,
        tuning: LAYERED_TUNING,
        toolPolicy: "guard",
        toolReserveLeadTicks: lead,
      });
    expect(run().toolReserveLeadTicks).toBe(TOOL_RESERVE_LEAD_TICKS);
    expect(TOOL_RESERVE_LEAD_TICKS).toBe(3);
    expect(run(6).toolReserveLeadTicks).toBe(6);
    // Step123: the wood bound is echoed the same way, and its default is the
    // Step120 behaviour — the argument is what the guard really received.
    expect(run().woodWakeCap).toBe("stock");
    // A wider window cannot make the guard act LESS often than a narrow one.
    const narrow = run(2).guard.urgentTicks;
    const wide = run(6).guard.urgentTicks;
    expect(wide).toBeGreaterThanOrEqual(narrow);
  });
});
