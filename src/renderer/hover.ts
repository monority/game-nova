import * as THREE from "three";
import { TILE } from "./scene/grid.js";

/**
 * Hover feedback (Step162 split out of `renderer.ts`): ONE reusable mesh,
 * green when the cell accepts the current placement, red when it refuses.
 * It lives outside the rebuilt groups, so it is created once and disposed with
 * the renderer.
 */
export interface Hover {
  mesh: THREE.Mesh;
  set(cell: { x: number; y: number } | null, valid: boolean): void;
  dispose(): void;
}

export function createHover(): Hover {
  const material = new THREE.MeshBasicMaterial({
    color: 0x44ff88,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(TILE * 0.95, 0.08, TILE * 0.95),
    material,
  );
  mesh.visible = false;

  return {
    mesh,
    set(cell: { x: number; y: number } | null, valid: boolean): void {
      if (!cell) {
        mesh.visible = false;
        return;
      }
      material.color.setHex(valid ? 0x44ff88 : 0xff4455);
      mesh.position.set((cell.x + 0.5) * TILE, 0.05, (cell.y + 0.5) * TILE);
      mesh.visible = true;
    },
    dispose(): void {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
