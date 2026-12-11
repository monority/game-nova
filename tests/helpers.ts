import { cellKey } from "@/domain/shared/cells.js";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { allRoadCells } from "@/domain/road/road.js";
import { applyCommand } from "@/domain/simulation/commands.js";

/**
 * Step179 — a fixture that places a technology-gated building is usually
 * measuring something else (storage, logistics, the wood gate). Granting the
 * technology directly keeps the fixture about its subject without paying a
 * research step it does not test.
 */
export function grantTech(state: { researchedTechs: string[] }, techId: string): void {
  if (!state.researchedTechs.includes(techId)) state.researchedTechs.push(techId);
}

export function mustOk(result: { ok: boolean; reason?: string }): void {
  if (!result.ok) throw new Error(`command failed: ${result.reason ?? "?"}`);
}


/** First buildable cell (skips terrain, deposits, buildings, roads), scanning y asc / x asc. */
export function freeCell(state: GameState, skip = new Set<string>()): { x: number; y: number } {
  const occupied = allRoadCells(state.roads);
  for (const building of Object.values(state.buildings)) {
    occupied.add(cellKey(building.x, building.y));
  }
  for (const key of Object.keys(state.woodDeposits)) occupied.add(key);
  for (const key of Object.keys(state.stoneDeposits)) occupied.add(key);
  // Placement refuses a deposit cell (Step152: foraging grounds included), so
  // a fixture that picked one would measure the refusal, not the law.
  for (const key of Object.keys(state.foodDeposits)) occupied.add(key);
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const key = cellKey(x, y);
      if (state.world.blockedCells[key] || occupied.has(key) || skip.has(key)) continue;
      return { x, y };
    }
  }
  throw new Error("no free cell");
}

/** Orthogonal neighbors (y/x order irrelevant here). */
export function neighborsOf(x: number, y: number): Array<{ x: number; y: number }> {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

/** Free orthogonal neighbor of a cell (bounds, terrain, deposits, buildings, roads). */
export function adjacentFree(
  state: GameState,
  x: number,
  y: number,
): { x: number; y: number } {
  const roads = allRoadCells(state.roads);
  const spot = neighborsOf(x, y).find((c) => {
    if (c.x < 0 || c.y < 0 || c.x >= state.world.width || c.y >= state.world.height) return false;
    const key = cellKey(c.x, c.y);
    if (state.world.blockedCells[key] || roads.has(key)) return false;
    if (state.woodDeposits[key] || state.stoneDeposits[key] || state.foodDeposits[key]) return false;
    return !Object.values(state.buildings).some((b) => b.x === c.x && b.y === c.y);
  });
  if (!spot) throw new Error("no adjacent free cell");
  return spot;
}


/**
 * Remove every player building and road, leaving the Colony Center anchor.
 * Lets unit tests isolate a mechanic from the D2 day-0 colony without
 * hiding the product (the strip itself runs through real commands).
 */
export function stripToAnchor(state: GameState): void {
  for (const id of Object.keys(state.buildings)) {
    if (id === "colony-center") continue;
    const result = applyCommand(state, { kind: "removeBuilding", id });
    if (!result.ok) throw new Error("strip failed: " + result.reason);
  }
  for (const road of Object.values(state.roads)) {
    const result = applyCommand(state, { kind: "removeRoads", cells: [...road.cells] });
    if (!result.ok) throw new Error("strip roads failed: " + result.reason);
  }
}

/**
 * Fixture state for tests that are NOT about construction cost. Since D3
 * (2026-11-20) placement is paid in materials, so a fixture that builds freely
 * is granted a stock. Cost tests keep calling createInitialState and set their
 * own materials, or assert the day-0 stock.
 *
 * Age 1 pays in WOOD (2026-12-04, `woodCost`): without timber in the fixture,
 * every building is refused with `insufficientWood` and the test measures the
 * fixture instead of the law. Planks and stone stay because Age 2 things
 * (warehouse, workshop frame, house rungs) are still paid in them.
 */
export function stockedState(config: Parameters<typeof createInitialState>[0]): GameState {
  const state = createInitialState(config);
  // The stocked fixture is a DEVELOPED colony (Age 2, 2026-12-04): money is
  // minted at Age 2, the workshop unlocks there, and roads are paid from there.
  // A test about commerce, tools, pollution or transformation is a test about a
  // colony that has already left the stone age; the tests that are ABOUT Age 1
  // (opening, milestones, stone-age loop) set `state.age = 1` themselves and say
  // so.
  state.age = 2;
  state.resources.wood += 200;
  state.resources.planks += 200;
  state.resources.stone += 200;
  // The treasury ships empty (2026-12-04) and roads are paid from Age 2 on, so
  // a fixture that builds freely needs money as soon as it steps past the
  // stone age — otherwise every road is refused with `insufficientMoney` and
  // the test measures the fixture, not the law.
  state.resources.money += 1000;
  return state;
}
