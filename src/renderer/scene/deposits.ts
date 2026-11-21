import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import { TILE } from "./grid.js";

export function buildDeposits(state: GameState): THREE.Group {
  const group = new THREE.Group();
  const woodMaterial = new THREE.MeshLambertMaterial({ color: 0x2e7d32 });
  const stoneMaterial = new THREE.MeshLambertMaterial({ color: 0x616161 });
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
