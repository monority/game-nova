import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import type { GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import {
  PLANKS_PER_WORKSHOP_PER_TICK,
  transformingWorkshops,
  WOOD_PER_PLANK_BATCH,
} from "@/domain/production/transformation.js";
import { assignJobs } from "@/domain/jobs/jobs.js";
import { adjacentFree, freeCell, mustOk, stockedState, stripToAnchor } from "./helpers.js";

const CONFIG = { seed: "transform-test", width: 16, height: 16 };

function freshState(): GameState {
  return stockedState(CONFIG);
}

/** Isolated colony, then a staffed, road-connected, operational workshop. */
function placeStaffedWorkshop(state: GameState): string {
  stripToAnchor(state);
  const road = freeCell(state);
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
  const adj = adjacentFree(state, road.x, road.y);
  state.resources.water = Math.max(state.resources.water, 1);
  mustOk(applyCommand(state, { kind: "placeBuilding", type: "workshop", x: adj.x, y: adj.y }));
  state.population = 1;
  stepTicks(state, 2);
  const id = Object.keys(state.buildings).find((k) => state.buildings[k]?.type === "workshop");
  if (!id) throw new Error("workshop missing");
  // The placement charge (3 planks, D3) is not what transformation measures.
  state.resources.planks = 0;
  return id;
}

describe("transformation invariants (Step006)", () => {
  it("follows the documented recipe: −2 wood, +2 planks per staffed workshop (ADR 20/11)", () => {
    expect([WOOD_PER_PLANK_BATCH, PLANKS_PER_WORKSHOP_PER_TICK]).toEqual([2, 2]);
    const state = freshState();
    placeStaffedWorkshop(state);
    state.resources.wood = 10;
    // W1: la loi dote l'atelier avec le bois PRÉSENT à la phase d'affectation.
    // Le stocker après le dernier tick ne staffe personne — on rejoue la phase,
    // sinon ce test mesurerait l'absence de bras, pas la recette.
    assignJobs(state);
    const wood = state.resources.wood;
    const planks = state.resources.planks;
    stepTicks(state, 1);
    expect(state.resources.wood).toBe(wood - 2);
    expect(state.resources.planks).toBe(planks + 2);
  });

  it("transforms nothing without a worker or without a full batch (all-or-nothing)", () => {
    const idle = freshState();
    stripToAnchor(idle);
    // L'entretien commence à l'âge 3 (propriétaire, 2026-12-05) : c'est la
    // seule ligne que ce fixture paie, il la lit donc là où elle existe.
    idle.age = 3;
    idle.population = 0; // D2 ships pop 10: zero it before maturation staffing
    const road = freeCell(idle);
    mustOk(applyCommand(idle, { kind: "placeRoads", cells: [cellKey(road.x, road.y)] }));
    const adj = adjacentFree(idle, road.x, road.y);
    idle.resources.water = 1;
    mustOk(applyCommand(idle, { kind: "placeBuilding", type: "workshop", x: adj.x, y: adj.y }));
    idle.resources.planks = 0; // not the charge under test
    stepTicks(idle, 2);
    expect(idle.population).toBe(0);
    idle.resources.wood = 10;
    assignJobs(idle); // W1: personne, donc atelier non doté malgré le bois
    const money = idle.resources.money;
    stepTicks(idle, 1);
    expect(idle.resources.wood).toBe(10); // no transformation, no plank bonus
    expect(idle.resources.money).toBe(money - 1); // gate closed: upkeep only
    expect(idle.resources.planks).toBe(0);

    const short = freshState();
    placeStaffedWorkshop(short);
    short.resources.wood = 1;
    assignJobs(short); // un lot incomplet : la loi ne dote pas l'atelier
    stepTicks(short, 1);
    expect(short.resources).toMatchObject({ wood: 1, planks: 0 });

    const empty = freshState();
    placeStaffedWorkshop(empty);
    // The stocked fixture now carries timber (Step151): an empty stock has to be
    // stated for the "no lot, no planks" case to measure the law.
    empty.resources.wood = 0;
    stepTicks(empty, 1);
    expect(empty.resources).toMatchObject({ wood: 0, planks: 0 });

    // The batch is per workshop: 2 wood feeds ONE of two staffed workshops,
    // so a second workshop's 2 planks are never minted from wood the colony
    // does not have.
    const paired = freshState();
    stripToAnchor(paired);
    const buildable = (x: number, y: number) =>
      !paired.world.blockedCells[cellKey(x, y)] &&
      !Object.values(paired.buildings).some((b) => b.x === x && b.y === y);
    let lane: { x: number; y: number } | null = null;
    for (let y = 1; y < 15 && !lane; y++) {
      for (let x = 1; x < 13; x++) {
        if ([x, x + 1].every((cx) => buildable(cx, y)) && buildable(x - 1, y) && buildable(x + 2, y)) {
          lane = { x, y };
          break;
        }
      }
    }
    if (!lane) throw new Error("no free road pair");
    mustOk(
      applyCommand(paired, {
        kind: "placeRoads",
        cells: [cellKey(lane.x, lane.y), cellKey(lane.x + 1, lane.y)],
      }),
    );
    paired.resources.water = 5;
    mustOk(applyCommand(paired, { kind: "placeBuilding", type: "workshop", x: lane.x - 1, y: lane.y }));
    mustOk(applyCommand(paired, { kind: "placeBuilding", type: "workshop", x: lane.x + 2, y: lane.y }));
    paired.population = 2;
    stepTicks(paired, 2); // both operational and staffed
    paired.resources.wood = WOOD_PER_PLANK_BATCH; // one batch, two workshops
    // W1: le budget est débité atelier par atelier — le second ne peut pas se
    // voir promettre le lot du premier, donc il n'est pas doté du tout.
    assignJobs(paired);
    const stock = paired.resources.planks;
    stepTicks(paired, 1);
    expect(paired.resources).toMatchObject({ wood: 0, planks: stock + 2 });
  });

  it("feeds floor(wood / 2) workshops: one log never buys a second batch", () => {
    // La borne que `transformingWorkshops` documente (« W bois nourrit
    // floor(W / 2) ateliers ») n'avait aucun observateur : la mutation qui
    // rend un atelier de plus survivait à toute la suite (M5, banc des 71
    // mutations, 2026-12-05). L'affectation budgette déjà 2 bois par atelier,
    // donc la seule façon de voir la borne est de staffer deux ateliers à la
    // main puis de lire la fonction pure avec un bois IMPAIR : 3 bois = 1 lot,
    // pas 2. Sans la borne, le second atelier fabriquerait deux planches avec
    // un bois que la colonie n'a pas.
    const state = freshState();
    stripToAnchor(state);
    const buildable = (x: number, y: number) =>
      !state.world.blockedCells[cellKey(x, y)] &&
      !Object.values(state.buildings).some((b) => b.x === x && b.y === y);
    let lane: { x: number; y: number } | null = null;
    for (let y = 1; y < 15 && !lane; y++) {
      for (let x = 1; x < 13; x++) {
        if ([x, x + 1].every((cx) => buildable(cx, y)) && buildable(x - 1, y) && buildable(x + 2, y)) {
          lane = { x, y };
          break;
        }
      }
    }
    if (!lane) throw new Error("no free road pair");
    mustOk(
      applyCommand(state, {
        kind: "placeRoads",
        cells: [cellKey(lane.x, lane.y), cellKey(lane.x + 1, lane.y)],
      }),
    );
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "workshop", x: lane.x - 1, y: lane.y }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "workshop", x: lane.x + 2, y: lane.y }));
    // Staffing by hand: the question is the batch bound, not the assignment.
    for (const workshop of Object.values(state.buildings)) {
      if (workshop.type !== "workshop") continue;
      workshop.status = "operational";
      workshop.constructionTicksLeft = 0;
      workshop.active = true;
      workshop.staffed = true;
    }
    state.age = 1; // no tool bill: nothing rests a workshop for it
    state.resources.wood = 3;
    expect(transformingWorkshops(state)).toHaveLength(1);
    state.resources.wood = 5;
    expect(transformingWorkshops(state)).toHaveLength(2);
  });

});

describe("quarry timber gate (Step151, 2026-12-04)", () => {
  it("requires 8 wood, no plank, no stone, and never accepts money instead", () => {
    const state = freshState();
    stripToAnchor(state);
    // Step179 : la carrière est tenue par Maçonnerie. Ce cas mesure la PORTE
    // du bois, pas la techno : on la paie avant de régler le bois à 7.
    mustOk(applyCommand(state, { kind: "researchTech", techId: "masonry" }));
    const spot = freeCell(state);
    state.resources.wood = 7;
    expect(
      applyCommand(state, { kind: "placeBuilding", type: "quarry", x: spot.x, y: spot.y }),
    ).toEqual({ ok: false, reason: "insufficientWood" });

    state.resources.wood = 8;
    const stoneBefore = state.resources.stone;
    const planksBefore = state.resources.planks;
    const moneyBefore = state.resources.money;
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "quarry", x: spot.x, y: spot.y }));
    expect(state.resources.wood).toBe(0);
    expect(state.resources.planks).toBe(planksBefore); // the quarry is never charged planks
    // The bootstrap building is free of money and of stone (D3): charging it
    // stone would make the only stone producer impossible to build.
    expect(state.resources.money).toBe(moneyBefore);
    expect(state.resources.stone).toBe(stoneBefore); // the quarry is never charged stone

    const rich = freshState();
    stripToAnchor(rich);
    mustOk(applyCommand(rich, { kind: "researchTech", techId: "masonry" }));
    rich.resources.money = 1000; // money cannot substitute for timber
    rich.resources.wood = 0;
    const other = freeCell(rich);
    expect(
      applyCommand(rich, { kind: "placeBuilding", type: "quarry", x: other.x, y: other.y }),
    ).toEqual({ ok: false, reason: "insufficientWood" });

    // Heavy buildings cannot pay stone with money either.
    const heavy = freshState();
    stripToAnchor(heavy);
    mustOk(applyCommand(heavy, { kind: "researchTech", techId: "masonry" }));
    heavy.resources.planks = 200;
    heavy.resources.stone = 7;
    const yard = freeCell(heavy);
    heavy.resources.money = 1000;
    expect(
      applyCommand(heavy, { kind: "placeBuilding", type: "warehouse", x: yard.x, y: yard.y }),
    ).toEqual({ ok: false, reason: "insufficientStone" });

    // A residence is paid in PLANKS at Age 2 and in nothing else (owner,
    // 2026-12-05): `freshState` is a developed colony, so the catalogue's
    // timber column is not what it costs here — and the timber it owns is not
    // spent on the house.
    const free = freshState();
    stripToAnchor(free);
    free.resources.wood = 3;
    free.resources.planks = 3;
    free.resources.money = 5;
    const home = freeCell(free);
    mustOk(applyCommand(free, { kind: "placeBuilding", type: "residence", x: home.x, y: home.y }));
    expect(free.resources.planks).toBe(0);
    expect(free.resources.wood).toBe(3);
    expect(free.resources.money).toBe(5);
  });
});

