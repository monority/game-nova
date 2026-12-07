import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { getAlerts } from "@/application/queries/analysis.js";
import { getColonyStats } from "@/application/queries/stats.js";
import { idleLine, workforceLine } from "@/app/ui/copy/workforce.js";
import { assignJobs } from "@/domain/jobs/jobs.js";
import { stockedState, mustOk, stripToAnchor } from "./helpers.js";

const CONFIG = { seed: "staffing-test", width: 16, height: 16 };

function freshState(): GameState {
  return stockedState(CONFIG);
}

/** Bare colony: anchor only, no population, empty treasury. */
function bare(): GameState {
  const state = freshState();
  stripToAnchor(state);
  state.population = 0; // isolate the overview from D2's starting colonists
  state.resources.money = 0;
  return state;
}

/** Road-connected operational workplace row along y=2 (world has no blocked cells there). */
function workplaceRow(
  state: GameState,
  types: Array<"farm" | "well" | "workshop" | "lumberCamp" | "quarry" | "park">,
): void {
  state.resources.money = 500;
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(0, 3), cellKey(1, 3), cellKey(2, 3)] }));
  types.forEach((type, i) => {
    mustOk(applyCommand(state, { kind: "placeBuilding", type, x: i, y: 2 }));
  });
  stepTicks(state, 2); // operational; staffing runs at the end of tick 2
}

describe("getStaffingOverview (Step025)", () => {
  it("ranks workplaces canonically (y, x, id), staffs in rank order, leaves the tail idle", () => {
    const ranked = bare();
    ranked.resources.money = 500;
    mustOk(applyCommand(ranked, { kind: "placeRoads", cells: [cellKey(0, 3), cellKey(1, 3), cellKey(0, 0)] }));
    mustOk(applyCommand(ranked, { kind: "placeBuilding", type: "farm", x: 0, y: 2 }));
    mustOk(applyCommand(ranked, { kind: "placeBuilding", type: "farm", x: 1, y: 2 }));
    mustOk(applyCommand(ranked, { kind: "placeBuilding", type: "farm", x: 0, y: 1 }));
    stepTicks(ranked, 2);
    ranked.population = 10;
    const overview = getStaffingOverview(ranked);
    expect(overview.eligible).toBe(3);
    expect(overview.entries.map((e) => [e.x, e.y])).toEqual([[0, 1], [0, 2], [1, 2]]);
    expect(overview.entries.map((e) => e.order)).toEqual([1, 2, 3]);

    const short = bare();
    workplaceRow(short, ["farm", "well", "workshop"]);
    short.population = 2;
    const two = getStaffingOverview(short);
    expect(two).toMatchObject({ workers: 2, eligible: 3, staffed: 2 });
    expect(two.entries.map((e) => e.state)).toEqual(["staffed", "staffed", "idle"]);
    // an idle tail reports no-workers (road access is not the cause). The
    // filter is the collection the loop walks, so it is pinned first: an empty
    // tail would otherwise pass while checking nothing.
    const idle = two.entries.filter((e) => e.state === "idle");
    expect(idle).toHaveLength(1);
    for (const entry of idle) {
      expect(entry.reason).toBe("no-workers");
    }
    // staffing line: rank and state
    const line = (index: number) => two.entries[index]?.staffingLine;
    expect(line(0)).toBe("affectation 1/3 · avec ouvrier");
    expect(line(2)).toBe("affectation 3/3 · sans ouvrier");
  });

  it("reports no-road, mothballed and under-construction as ineligible, and lists no non-workplace", () => {
    const unconnected = bare();
    unconnected.resources.money = 500;
    mustOk(applyCommand(unconnected, { kind: "placeBuilding", type: "farm", x: 3, y: 3 }));
    stepTicks(unconnected, 2);
    unconnected.population = 5;
    const road1 = getStaffingOverview(unconnected);
    expect(road1).toMatchObject({ eligible: 0, unconnected: 1 });
    expect(road1.entries[0]).toMatchObject({ state: "no-road", order: null });

    const mothballed = bare();
    workplaceRow(mothballed, ["farm", "well"]);
    const farmId = Object.values(mothballed.buildings).find((b) => b.type === "farm")?.id;
    if (!farmId) throw new Error("farm missing");
    mustOk(applyCommand(mothballed, { kind: "setBuildingActive", id: farmId, active: false }));
    stepTicks(mothballed, 1);
    mothballed.population = 5;
    const off = getStaffingOverview(mothballed);
    expect(off.eligible).toBe(1);
    expect(off.entries.find((e) => e.id === farmId)?.state).toBe("mothballed");
    // mothballing frees the worker: the well keeps its staff
    expect(off.entries.find((e) => e.type === "well")?.state).toBe("staffed");

    const building = bare();
    building.resources.money = 500;
    mustOk(applyCommand(building, { kind: "placeRoads", cells: [cellKey(0, 3)] }));
    mustOk(applyCommand(building, { kind: "placeBuilding", type: "farm", x: 0, y: 2 }));
    expect(getStaffingOverview(building).entries[0]).toMatchObject({
      state: "under-construction",
      order: null,
    });

    const homes = bare();
    homes.resources.money = 500;
    mustOk(applyCommand(homes, { kind: "placeRoads", cells: [cellKey(1, 1)] }));
    mustOk(applyCommand(homes, { kind: "placeBuilding", type: "residence", x: 1, y: 2 }));
    stepTicks(homes, 2);
    // "lists no non-workplace" stated as a count: the colony has no workplace
    // at all, so an empty list is the claim — and `.every` over an empty list
    // would have said the same thing about any implementation.
    expect(getStaffingOverview(homes).entries).toHaveLength(0);
  });


  it("ranks by priority class, not by cell, and reports what the phase actually staffed", () => {
    // Cell order and staffing order disagree: the well sits on x=0, the farm on
    // x=2. Ranked by cell, the overview used to call the well first and
    // "staffed" while the phase staffed the farm.
    const state = bare();
    state.resources.money = 500;
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(0, 3), cellKey(1, 3), cellKey(2, 3)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: 0, y: 2 }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 2, y: 2 }));
    stepTicks(state, 2);

    // One free colonist: the granary before the cistern.
    state.population = 1;
    stepTicks(state, 1);
    const farm = Object.values(state.buildings).find((b) => b.type === "farm");
    const well = Object.values(state.buildings).find((b) => b.type === "well");
    if (!farm || !well) throw new Error("workplaces missing");
    expect([farm.staffed, well.staffed]).toEqual([true, false]);

    const overview = getStaffingOverview(state);
    expect(overview.entries.map((e) => e.type)).toEqual(["farm", "well"]);
    expect(overview.entries.map((e) => e.order)).toEqual([1, 2]);
    expect(overview.entries[0]).toMatchObject({ state: "staffed", reason: null });
    expect(overview.entries[1]).toMatchObject({ state: "idle", reason: "no-workers" });
  });

  it("mirrors the hydric reserve instead of reporting the inverse assignment", () => {
    // During a water crisis the wells take ceil(pop/2) workers first. The old
    // overview ignored that pass, so it showed the farm staffed and the well
    // idle while the phase did the opposite.
    const state = bare();
    state.resources.money = 500;
    mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(0, 3), cellKey(1, 3)] }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "farm", x: 0, y: 2 }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: 1, y: 2 }));
    stepTicks(state, 2);

    state.population = 1;
    state.waterReserveLatched = true;
    assignJobs(state);
    const overview = getStaffingOverview(state);
    expect(overview.staffed).toBe(1);
    expect(overview.entries.find((e) => e.type === "well")).toMatchObject({ state: "staffed" });
    expect(overview.entries.find((e) => e.type === "farm")).toMatchObject({
      state: "idle",
      reason: "no-workers",
    });
    // ...and the surface agrees with the flags the phase wrote.
    const byType = new Map(Object.values(state.buildings).map((b) => [b.type, b.staffed]));
    expect(byType.get("well")).toBe(true);
    expect(byType.get("farm")).toBe(false);
  });

});

describe("workforce alerts (Step025, reworked Step057 F5, reopened Step156)", () => {
  it("names the posts left without a worker, the hands short and the two levers", () => {
    const shortage = bare();
    workplaceRow(shortage, ["farm", "well", "workshop"]);
    shortage.population = 1; // 1/3: the D2-style permanent shortage
    // the fact reaches the stats surface...
    expect(getColonyStats(shortage)).toMatchObject({
      staffedWorkplaces: 1,
      eligibleWorkplaces: 3,
    });
    // ...and Step156 makes the stream say WHICH posts and what frees a hand.
    // The old `Workforce:` ratio prefix stays retired (Step057 F5): this line
    // is about posts, not about a number the panel already carries.
    expect(getAlerts(shortage).find((a) => a.message.startsWith("Postes :"))).toEqual({
      severity: "info",
      message:
        "Postes : 1 Atelier · 1 Puits sans ouvrier — 2 mains manquantes (une maison en ajoute une ; un poste occupé mis au repos en libère une)",
    });
    expect(getAlerts(shortage).some((a) => a.message.startsWith("Ouvriers :"))).toBe(false);

    // A post skipped for missing INPUT is not short of hands and must not join
    // the line (the same verdict split Step143 pinned on the idle row).
    const starved = bare();
    workplaceRow(starved, ["farm", "well", "workshop"]);
    starved.population = 3;
    starved.resources.wood = 0;
    expect(getAlerts(starved).some((a) => a.message.startsWith("Postes :"))).toBe(false);

    // Every post staffed: nothing to say.
    const connected = bare();
    workplaceRow(connected, ["farm", "well"]);
    connected.population = 5;
    expect(getStaffingOverview(connected).unconnected).toBe(0);
    expect(getAlerts(connected).some((a) => a.message.startsWith("Postes :"))).toBe(false);

    // A colony with no inhabitants has no workforce to report at all.
    const empty = bare();
    workplaceRow(empty, ["farm", "well"]);
    empty.population = 0;
    expect(getAlerts(empty).some((a) => a.message.startsWith("Postes :"))).toBe(false);
  });

  it("pluralises a repeated kind instead of stacking singular names (Step157)", () => {
    // Regression: the grouping has always counted two workshops as one row,
    // but the row rendered the catalog's singular twice — "2 Atelier". The
    // count is the probe: two vacant workshops and one vacant well must read
    // as "2 Ateliers · 1 Puits". The singular is pinned by the case above;
    // a naive `+s` would also ship "Quarrys".
    const repeated = bare();
    repeated.resources.money = 500;
    mustOk(
      applyCommand(repeated, {
        kind: "placeRoads",
        cells: [cellKey(0, 3), cellKey(1, 3), cellKey(2, 3), cellKey(3, 3)],
      }),
    );
    for (const [type, x] of [
      ["farm", 0],
      ["well", 1],
      ["workshop", 2],
      ["workshop", 3],
    ] as const) {
      mustOk(applyCommand(repeated, { kind: "placeBuilding", type, x, y: 2 }));
    }
    stepTicks(repeated, 2);
    repeated.population = 1; // the farm takes the only hand: two shops and the well are vacant
    expect(getAlerts(repeated).find((a) => a.message.startsWith("Postes :"))).toEqual({
      severity: "info",
      message:
        "Postes : 2 Ateliers · 1 Puits sans ouvrier — 3 mains manquantes (une maison en ajoute une ; un poste occupé mis au repos en libère une)",
    });
  });

  it("reports road access as its own line, unchanged", () => {
    const stranded = bare();
    stranded.resources.money = 500;
    mustOk(applyCommand(stranded, { kind: "placeBuilding", type: "farm", x: 3, y: 3 }));
    stepTicks(stranded, 2);
    stranded.population = 5;
    expect(getAlerts(stranded).find((a) => a.message.startsWith("Postes :"))).toEqual({
      severity: "info",
      message: "Postes : 1 sans accès routier",
    });
  });
});

describe("the ceiling's cost, by kind (Step095)", () => {
  it("names the posts the assignment left idle, with the catalog's own names", () => {
    const short = bare();
    workplaceRow(short, ["farm", "well", "workshop"]);
    short.population = 1;
    const stats = getColonyStats(short);
    expect(stats).toMatchObject({ staffedWorkplaces: 1, eligibleWorkplaces: 3 });
    // Both kinds are counted once, and the list is a group, not the entries:
    // equal counts fall back to the catalog name so the row cannot reshuffle.
    const noWorkers = [{ reason: "no_workers", label: "sans ouvrier", count: 1 }];
    expect(stats.idleWorkplaces).toEqual([
      { type: "workshop", name: "Atelier", count: 1, causes: noWorkers },
      { type: "well", name: "Puits", count: 1, causes: noWorkers },
    ]);
  });

  it("groups a repeated kind and stays empty when every post is staffed", () => {
    const two = bare();
    two.resources.money = 500;
    // Four road cells, so the second workshop is CONNECTED — an unconnected
    // post is not idle for want of a worker and must not join this line.
    mustOk(
      applyCommand(two, {
        kind: "placeRoads",
        cells: [cellKey(0, 3), cellKey(1, 3), cellKey(2, 3), cellKey(3, 3)],
      }),
    );
    for (const [type, x] of [
      ["farm", 0],
      ["well", 1],
      ["workshop", 2],
      ["workshop", 3],
    ] as const) {
      mustOk(applyCommand(two, { kind: "placeBuilding", type, x, y: 2 }));
    }
    stepTicks(two, 2);
    two.population = 1;
    expect(getColonyStats(two).idleWorkplaces).toEqual([
      {
        type: "workshop",
        name: "Atelier",
        count: 2,
        causes: [{ reason: "no_workers", label: "sans ouvrier", count: 2 }],
      },
      {
        type: "well",
        name: "Puits",
        count: 1,
        causes: [{ reason: "no_workers", label: "sans ouvrier", count: 1 }],
      },
    ]);

    const full = bare();
    workplaceRow(full, ["farm", "well", "workshop"]);
    full.population = 3;
    full.resources.wood = 8;
    expect(getColonyStats(full).idleWorkplaces).toEqual([]);

    // Same colony, no wood: the third post is unstaffed, but it is short of
    // INPUT — the tick's own verdict — not of hands. The line names it WITH
    // that cause (Step143): dropping it read exactly like a shortage of
    // colonists, and left the player no way to find the workshop the tick had
    // skipped.
    const starved = bare();
    workplaceRow(starved, ["farm", "well", "workshop"]);
    starved.population = 3;
    starved.resources.wood = 0;
    // Step096: the reason reads the ASSIGNMENT's own rejection, so the two
    // answers a surface can ask for agree — `no-input`, not `no-workers`.
    expect(getStaffingOverview(starved).entries.map((e) => [e.state, e.reason, e.activity])).toEqual([
      ["staffed", null, "operational"],
      ["staffed", null, "operational"],
      ["idle", "no-input", "insufficient_input"],
    ]);
    expect(getColonyStats(starved).idleWorkplaces).toEqual([
      {
        type: "workshop",
        name: "Atelier",
        count: 1,
        causes: [{ reason: "insufficient_input", label: "sans matière", count: 1 }],
      },
    ]);
  });

  it("names a post the road never reached and a post the player mothballed (Step143)", () => {
    const colony = bare();
    colony.resources.money = 500;
    // Road only along x = 0..1: the well at x = 5 is never eligible.
    mustOk(
      applyCommand(colony, { kind: "placeRoads", cells: [cellKey(0, 3), cellKey(1, 3)] }),
    );
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "farm", x: 0, y: 2 }));
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "well", x: 5, y: 2 }));
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "workshop", x: 1, y: 2 }));
    stepTicks(colony, 2);
    const camp = Object.values(colony.buildings).find((b) => b.type === "workshop");
    if (!camp) throw new Error("workshop not placed");
    // The player's own act: a post that exists and holds nobody.
    mustOk(applyCommand(colony, { kind: "setBuildingActive", id: camp.id, active: false }));
    colony.population = 3;

    // Neither is short of hands, so the ratio above cannot see them — and the
    // old line filtered BOTH out (`state` was `"idle"` only). Equal counts
    // fall back to the catalog name, so "Atelier" comes before "Puits".
    expect(getColonyStats(colony).idleWorkplaces).toEqual([
      {
        type: "workshop",
        name: "Atelier",
        count: 1,
        causes: [{ reason: "inactive", label: "au repos", count: 1 }],
      },
      {
        type: "well",
        name: "Puits",
        count: 1,
        causes: [{ reason: "disconnected", label: "sans route", count: 1 }],
      },
    ]);
  });

  it("splits one kind by cause instead of blaming the workforce for both (Step143)", () => {
    const colony = bare();
    colony.resources.money = 500;
    mustOk(
      applyCommand(colony, {
        kind: "placeRoads",
        cells: [0, 1, 2, 3, 4].map((x) => cellKey(x, 3)),
      }),
    );
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "farm", x: 0, y: 2 }));
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "well", x: 1, y: 2 }));
    // Two workshops, then no wood: the first is skipped by the conditional
    // wood budget (`no-input`), the camp takes the last free pair of hands and
    // the second workshop is short of HANDS (`no-workers`) — one kind, two
    // different causes, which a single group count cannot say.
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "workshop", x: 2, y: 2 }));
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "lumberCamp", x: 3, y: 2 }));
    mustOk(applyCommand(colony, { kind: "placeBuilding", type: "workshop", x: 4, y: 2 }));
    stepTicks(colony, 2);
    colony.population = 3;
    colony.resources.wood = 0;

    expect(getStaffingOverview(colony).entries.map((e) => [e.type, e.state, e.activity])).toEqual([
      ["farm", "staffed", "operational"],
      ["well", "staffed", "operational"],
      ["workshop", "idle", "insufficient_input"],
      ["lumberCamp", "staffed", "insufficient_input"],
      ["workshop", "idle", "no_workers"],
    ]);
    const idle = getColonyStats(colony).idleWorkplaces;
    expect(idle).toEqual([
      {
        type: "workshop",
        name: "Atelier",
        count: 2,
        // Equal counts fall back to the tag, so the row cannot reshuffle.
        causes: [
          { reason: "insufficient_input", label: "sans matière", count: 1 },
          { reason: "no_workers", label: "sans ouvrier", count: 1 },
        ],
      },
    ]);
    // R1's third term: every colonist holds a post, so no hand is spare —
    // the two vacant workshops are the whole story.
    expect(getColonyStats(colony).spareWorkers).toBe(0);
  });
});

describe("the workforce rows (Step143 R1)", () => {
  it("names the cause on the idle row and states the free hands on the ratio", () => {
    // Short of hands: no tag, so the reference line keeps the length it had.
    const short = bare();
    workplaceRow(short, ["farm", "well", "workshop"]);
    short.population = 1;
    const shortStats = getColonyStats(short);
    expect(workforceLine(shortStats)).toBe("1 / 3 occupés");
    expect(idleLine(shortStats)).toBe("1 Atelier · 1 Puits");

    // Short of WOOD: the same ratio, but the row now says why.
    const starved = bare();
    workplaceRow(starved, ["farm", "well", "workshop"]);
    starved.population = 3;
    starved.resources.wood = 0;
    const starvedStats = getColonyStats(starved);
    // One hand is spare AND the workshop is vacant for want of wood: the
    // ratio alone would have read as a shortage of hands.
    expect(workforceLine(starvedStats)).toBe("2 / 3 occupés · 1 sans poste");
    expect(idleLine(starvedStats)).toBe("1 Atelier (sans matière)");

    // More hands than posts: the ratio is full, and the spare count is the
    // only thing that says two colonists have nothing to do.
    const spare = bare();
    workplaceRow(spare, ["farm", "well"]);
    spare.population = 4;
    const spareStats = getColonyStats(spare);
    expect(workforceLine(spareStats)).toBe("2 / 2 occupés · 2 sans poste");
    expect(idleLine(spareStats)).toBe("");

    // Every post staffed: the spare term is not paid for (Step119's rule).
    const full = bare();
    workplaceRow(full, ["farm", "well", "workshop"]);
    full.population = 3;
    full.resources.wood = 8;
    const fullStats = getColonyStats(full);
    expect(workforceLine(fullStats)).toBe("3 / 3 occupés");
    expect(idleLine(fullStats)).toBe("");
  });
});
