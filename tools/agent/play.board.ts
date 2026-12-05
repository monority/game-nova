import type { GameState } from "@/domain/simulation/state.js";
import { allRoadCells } from "@/domain/road/road.js";
import { cellKey } from "@/domain/shared/cells.js";

/**
 * Cell questions for the bench (Step153 pas 7), shared by `build` and `plan`:
 * both place a building and want a free neighbour for its road, and both must
 * answer with the game's own idea of an occupied cell rather than their own.
 */
export function isFree(state: GameState, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) return false;
  const key = cellKey(x, y);
  if (state.world.blockedCells[key]) return false;
  if (allRoadCells(state.roads).has(key)) return false;
  if (state.woodDeposits[key] || state.stoneDeposits[key]) return false;
  return !Object.values(state.buildings).some((b) => b.x === x && b.y === y);
}

export function neighbors(x: number, y: number): Array<{ x: number; y: number }> {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}
