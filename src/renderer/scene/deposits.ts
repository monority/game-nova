import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import { TILE } from "./grid.js";

export function buildDeposits(state: GameState): THREE.Group {
  const group = new THREE.Group();
  const woodMaterial = new THREE.MeshLambertMaterial({ color: 0x2e7d32 });
  const stoneMaterial = new THREE.MeshLambertMaterial({ color: 0x616161 });
  // Foraging grounds (Step152): berries, so the player can SEE where a hut is
  // worth placing and watch the patch thin out as the band eats it.
  const foodMaterial = new THREE.MeshLambertMaterial({ color: 0xc23b4a });
  for (const [key, deposit] of Object.entries(state.woodDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.Mesh(
      new THREE.ConeGeometry(0.3, 0.3 + Math.min(deposit.remaining, 20) * 0.03, 6),
      woodMaterial,
    );
    marker.position.set((x + 0.5) * TILE, 0.35, (y + 0.5) * TILE);
    group.add(marker);
  }
  for (const [key, deposit] of Object.entries(state.foodDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + Math.min(deposit.remaining, 20) * 0.008, 8, 6),
      foodMaterial,
    );
    marker.position.set((x + 0.5) * TILE, 0.28, (y + 0.5) * TILE);
    group.add(marker);
  }
  for (const [key, deposit] of Object.entries(state.stoneDeposits)) {
    if (deposit.remaining <= 0) continue;
    const { x, y } = parseCellKey(key);
    const marker = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28 + Math.min(deposit.remaining, 20) * 0.02),
      stoneMaterial,
    );
    marker.position.set((x + 0.5) * TILE, 0.35, (y + 0.5) * TILE);
    group.add(marker);
  }
  return group;
}
