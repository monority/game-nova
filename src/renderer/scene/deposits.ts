import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import { TILE } from "./grid.js";
import { addMerged } from "./merge.js";

/**
 * Deposits, one marker per cell (Step005/Step152). Step168 merges them per
 * material: the opening's 35 markers cost 35 draw calls, now 3. The marker
 * size still reads `remaining` (a thinning patch looks thinner), which is
 * already part of the deposit signature, so the merge changes no behaviour.
 */
export function buildDeposits(state: GameState): THREE.Group {
  const group = new THREE.Group();
  const woodMaterial = new THREE.MeshLambertMaterial({ color: 0x2e7d32 });
  const stoneMaterial = new THREE.MeshLambertMaterial({ color: 0x616161 });
  // Foraging grounds (Step152): berries, so the player can SEE where a hut is
  // worth placing and watch the patch thin out as the band eats it.
  const foodMaterial = new THREE.MeshLambertMaterial({ color: 0xc23b4a });
  const wood: THREE.BufferGeometry[] = [];
  const food: THREE.BufferGeometry[] = [];
  const stone: THREE.BufferGeometry[] = [];
  for (const [key, deposit] of Object.entries(state.woodDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.ConeGeometry(0.3, 0.3 + Math.min(deposit.remaining, 20) * 0.03, 6);
    marker.translate((x + 0.5) * TILE, 0.35, (y + 0.5) * TILE);
    wood.push(marker);
  }
  for (const [key, deposit] of Object.entries(state.foodDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.SphereGeometry(0.18 + Math.min(deposit.remaining, 20) * 0.008, 8, 6);
    marker.translate((x + 0.5) * TILE, 0.28, (y + 0.5) * TILE);
    food.push(marker);
  }
  for (const [key, deposit] of Object.entries(state.stoneDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.DodecahedronGeometry(0.28 + Math.min(deposit.remaining, 20) * 0.02);
    marker.translate((x + 0.5) * TILE, 0.35, (y + 0.5) * TILE);
    stone.push(marker);
  }
  addMerged(group, wood, woodMaterial);
  addMerged(group, food, foodMaterial);
  addMerged(group, stone, stoneMaterial);
  return group;
}
