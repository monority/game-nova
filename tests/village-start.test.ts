import { describe, expect, it } from "vitest";
import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { stepTicks } from "@/domain/simulation/tick.js";
import { START_KIT } from "@/content/openings.js";
import { SHIPPED_FOOD_DEPOSITS } from "@/content/world.js";
import { foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { parseSave, serialize } from "@/application/persistence/save.js";
import { mustOk, neighborsOf } from "./helpers.js";

/**
 * Step167 — the village start: an empty board, five colonists, the measured
 * kit, and the Colony Center left for the player to place. Step167-bis: the
 * land (wood, stone, foraging grounds) is already on the board — placing the
 * Center no longer plants anything — and the Center connects the buildings of
 * its square.
 */

const CONFIG = {
  seed: "village-bench",
  width: 24,
  height: 24,
  foodDeposits: SHIPPED_FOOD_DEPOSITS,
} as const;

function village(): GameState {
  return createInitialState(CONFIG, { opening: "village" });
}

function centerOf(state: GameState) {
  const center = state.buildings["colony-center"];
  if (!center) throw new Error("the Center was not placed");
  return center;
}

function parseCell(key: string): { x: number; y: number } {
  const [xs, ys] = key.split(",");
  const x = Number(xs);
  const y = Number(ys);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`bad cell key: ${key}`);
  return { x, y };
}

/** A free cell with no deposit under it (placement refuses deposit cells). */
function freeCellFor(state: GameState): { x: number; y: number } {
  const taken = new Set(Object.values(state.buildings).map((b) => cellKey(b.x, b.y)));
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key] || taken.has(key)) continue;
      if (state.woodDeposits[key] || state.stoneDeposits[key] || state.foodDeposits[key]) continue;
      return { x, y };
    }
  }
  throw new Error("no free cell");
}

/**
 * A workplace is staffed only when a road touches it (`no-road` is the
 * staffing reason), and roads are free before Age 3. The first loop therefore
 * includes the road bit, not just the hut.
 */
function roadNextTo(state: GameState, x: number, y: number): void {
  const spot = neighborsOf(x, y).find((c) => {
    if (c.x < 0 || c.y < 0 || c.x >= state.world.width || c.y >= state.world.height) return false;
    const key = cellKey(c.x, c.y);
    if (state.world.blockedCells[key]) return false;
    if (state.foodDeposits[key] || state.woodDeposits[key] || state.stoneDeposits[key]) return false;
    if (Object.values(state.roads).some((r) => r.cells.includes(key))) return false;
    return !Object.values(state.buildings).some((b) => b.x === c.x && b.y === c.y);
  });
  if (!spot) throw new Error("no road cell next to the workplace");
  mustOk(applyCommand(state, { kind: "placeRoads", cells: [cellKey(spot.x, spot.y)] }));
}

describe("village start (step 167)", () => {
  it("opens on an empty board with five colonists and the measured kit", () => {
    const state = village();
    expect(Object.keys(state.buildings)).toHaveLength(0);
    expect(state.population).toBe(START_KIT.population);
    expect(state.population).toBe(5);
    // Step169 : le kit est 0 / 0 / 0 — « au début on a rien ». Le camp de
    // bûcherons est gratuit, et le Centre rend 1 bois/tick : la colonie peut
    // toujours repartir.
    expect(state.resources.wood).toBe(0);
    expect(state.resources.food).toBe(0);
    expect(state.resources.water).toBe(0);
    // Nothing is wasted at the first tick: the caps are wider than the kit.
    expect(state.resources.food).toBeLessThan(foodCapacity(state));
    expect(state.resources.water).toBeLessThan(waterCapacity(state));
  });

  it("carries its foraging grounds before the anchor stands", () => {
    const state = village();
    expect(Object.keys(state.foodDeposits).length).toBeGreaterThan(0);
  });

  it("places the Center for free, operational at once, and plants nothing", () => {
    const state = village();
    const before = { foodDeposits: structuredClone(state.foodDeposits) };
    const spot = freeCellFor(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }));

    const center = centerOf(state);
    expect(center.x).toBe(spot.x);
    expect(center.y).toBe(spot.y);
    expect(center.status).toBe("operational");
    expect(center.constructionTicksLeft).toBe(0);
    // Free: the kit and the land are untouched by the pose.
    expect(state.resources.wood).toBe(0);
    expect(state.resources.food).toBe(0);
    expect(state.foodDeposits).toEqual(before.foodDeposits);
  });

  it("refuses a SECOND Center, and every illegal cell", () => {
    const state = village();
    const spot = freeCellFor(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }));

    expect(
      applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x + 1, y: spot.y }),
    ).toEqual({ ok: false, reason: "colonyCenterExists" });

    // The board checks belong to the FIRST anchor: once one stands, the
    // one-anchor rule answers before the map is even read.
    const bare = village();
    expect(
      applyCommand(bare, { kind: "placeBuilding", type: "colonyCenter", x: -1, y: 0 }),
    ).toEqual({ ok: false, reason: "outOfBounds" });
    expect(
      applyCommand(bare, {
        kind: "placeBuilding",
        type: "colonyCenter",
        x: bare.world.width,
        y: 0,
      }),
    ).toEqual({ ok: false, reason: "outOfBounds" });
  });

  it("refuses an occupied or blocked cell, and a deposit cell", () => {
    const state = village();
    const spot = freeCellFor(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }));

    // Occupied: the anchor itself.
    expect(
      applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }),
    ).toEqual({ ok: false, reason: "colonyCenterExists" });

    // Terrain: the village config seeds blocked cells, and a bare board reads
    // them (no anchor standing yet, so the map checks are reached).
    const other = village();
    const blockedKey = Object.keys(other.world.blockedCells)[0];
    if (blockedKey === undefined) throw new Error("the board has no terrain");
    const blocked = parseCell(blockedKey);
    expect(
      applyCommand(other, {
        kind: "placeBuilding",
        type: "colonyCenter",
        x: blocked.x,
        y: blocked.y,
      }),
    ).toEqual({ ok: false, reason: "blockedCell" });

    // A deposit cell: the anchor would sit on a resource nobody could mine.
    const third = createInitialState(
      { ...CONFIG, woodDeposits: [{ x: 2, y: 2, amount: 40 }] },
      { opening: "village" },
    );
    expect(
      applyCommand(third, { kind: "placeBuilding", type: "colonyCenter", x: 2, y: 2 }),
    ).toEqual({ ok: false, reason: "depositBlocked" });
  });

  it("leaves the same land whatever cell the player picks", () => {
    const a = village();
    const spotA = freeCellFor(a);
    mustOk(applyCommand(a, { kind: "placeBuilding", type: "colonyCenter", x: spotA.x, y: spotA.y }));

    // The builder's first pick and the farthest free cell: no overlap of
    // surroundings, so the two semis cannot agree by accident.
    const b = village();
    let spotB: { x: number; y: number } | null = null;
    let best = -1;
    const taken = new Set(Object.values(b.buildings).map((x) => cellKey(x.x, x.y)));
    for (let y = 0; y < b.world.height; y++) {
      for (let x = 0; x < b.world.width; x++) {
        const key = cellKey(x, y);
        if (b.world.blockedCells[key] || taken.has(key)) continue;
        if (b.woodDeposits[key] || b.stoneDeposits[key] || b.foodDeposits[key]) continue;
        const distance = Math.abs(x - spotA.x) + Math.abs(y - spotA.y);
        if (distance > best) {
          best = distance;
          spotB = { x, y };
        }
      }
    }
    if (!spotB) throw new Error("no far free cell");
    mustOk(applyCommand(b, { kind: "placeBuilding", type: "colonyCenter", x: spotB.x, y: spotB.y }));

    const groundsA = Object.keys(a.foodDeposits).sort();
    const groundsB = Object.keys(b.foodDeposits).sort();
    expect(groundsA.length).toBeGreaterThan(0);
    // Step167-bis : la pose ne sème plus rien — les deux sites lisent la même
    // carte, seul le choix stratégique du joueur change.
    expect(groundsB).toEqual(groundsA);
  });

  it("round-trips an anchorless save, and the load can still place the Center", () => {
    const state = village();
    const loaded = parseSave(serialize(state));
    expect(Object.keys(loaded.buildings)).toHaveLength(0);
    expect(loaded.population).toBe(5);
    const spot = freeCellFor(loaded);
    mustOk(
      applyCommand(loaded, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }),
    );
    expect(loaded.buildings["colony-center"]).toBeDefined();
  });

  it("does not throw while no Center stands", () => {
    const state = village();
    stepTicks(state, 3);
    expect(state.tick).toBe(3);
    expect(Object.keys(state.buildings)).toHaveLength(0);
  });

  it("holds five colonists for 60 ticks on the first loop: one house per colonist, 2 huts, 1 well", () => {
    const state = village();
    const spot = freeCellFor(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "colonyCenter", x: spot.x, y: spot.y }));

    // Step169: the kit ships no timber at all, so the fixture funds the loop it
    // measures — five houses (15), one well (5), two huts (4) = 24 wood.
    state.resources.wood = 30;
    // Five houses for five mouths: the roof is a need (Step167 P3), and the
    // ladder gives four beds per house from the first age.
    for (let i = 0; i < 5; i++) {
      const cell = freeCellFor(state);
      mustOk(applyCommand(state, { kind: "placeBuilding", type: "residence", x: cell.x, y: cell.y }));
    }
    // One well, on a road.
    const wellCell = freeCellFor(state);
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "well", x: wellCell.x, y: wellCell.y }));
    roadNextTo(state, wellCell.x, wellCell.y);

    // Two huts, each on its own ground (a hut feeds off an adjacent patch).
    const grounds = Object.keys(state.foodDeposits);
    let placed = 0;
    for (const groundKey of grounds) {
      if (placed === 2) break;
      const ground = parseCell(groundKey);
      const spotNextToGround = neighborsOf(ground.x, ground.y).find((c) => {
        const key = cellKey(c.x, c.y);
        if (c.x < 0 || c.y < 0 || c.x >= state.world.width || c.y >= state.world.height) return false;
        if (state.world.blockedCells[key]) return false;
        if (state.foodDeposits[key] || state.woodDeposits[key] || state.stoneDeposits[key]) return false;
        return !Object.values(state.buildings).some((b) => b.x === c.x && b.y === c.y);
      });
      if (!spotNextToGround) continue;
      const result = applyCommand(state, {
        kind: "placeBuilding",
        type: "gatheringHut",
        x: spotNextToGround.x,
        y: spotNextToGround.y,
      });
      if (!result.ok) continue;
      roadNextTo(state, spotNextToGround.x, spotNextToGround.y);
      placed += 1;
    }

    expect(placed).toBe(2);
    expect(state.population).toBe(5);
    stepTicks(state, 60);
    // The opening must not LOSE anybody. It may grow: the land feeds eleven.
    expect(state.population).toBeGreaterThanOrEqual(5);
  });
});
