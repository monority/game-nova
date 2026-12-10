import * as THREE from "three";
import { FOOD_HUT_REACH } from "@/domain/production/gathering.js";
import { TILE } from "./scene/grid.js";

/**
 * Hover feedback (Step162 split out of `renderer.ts`): ONE reusable mesh,
 * green when the cell accepts the current placement, red when it refuses.
 * It lives outside the rebuilt groups, so it is created once and disposed with
 * the renderer.
 */
export interface Hover {
  mesh: THREE.Mesh;
  /** Reach markers of the selected post (Step167-quater): the cells it will
   * work. Empty array clears them. */
  reachGroup: THREE.Group;
  set(cell: { x: number; y: number } | null, valid: boolean): void;
  setReach(cells: ReadonlyArray<{ x: number; y: number; distance?: number }> | null): void;
  dispose(): void;
}

/**
 * Enough markers for the widest reach the game ships. It is DERIVED from the
 * hut's walk (Step167-quinquies): the reach is a diamond of Manhattan radius r,
 * so 2r(r+1) cells — 12 for r = 2. A hard-coded 12 would have silently clipped
 * the markers the day the reach grows.
 */
const REACH_POOL = 2 * FOOD_HUT_REACH * (FOOD_HUT_REACH + 1);

/**
 * The reach pool: one thin translucent quad per cell, allocated once and
 * shown/hidden — a hover must never allocate geometry per pointer move.
 */
function createReachMarkers(): {
  group: THREE.Group;
  markers: THREE.Mesh[];
  geometry: THREE.BoxGeometry;
  material: THREE.MeshBasicMaterial;
} {
  const material = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const geometry = new THREE.BoxGeometry(TILE * 0.9, 0.04, TILE * 0.9);
  const group = new THREE.Group();
  const markers: THREE.Mesh[] = [];
  for (let i = 0; i < REACH_POOL; i += 1) {
    const marker = new THREE.Mesh(geometry, material);
    marker.visible = false;
    markers.push(marker);
    group.add(marker);
  }
  return { group, markers, geometry, material };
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

  const reach = createReachMarkers();
  const { group: reachGroup, markers, geometry: reachGeometry, material: reachMaterial } = reach;

  return {
    mesh,
    reachGroup,
    setReach(cells) {
      const list = cells ?? [];
      markers.forEach((marker, index) => {
        const cell = list[index];
        if (!cell) {
          marker.visible = false;
          return;
        }
        marker.position.set((cell.x + 0.5) * TILE, 0.02, (cell.y + 0.5) * TILE);
        marker.visible = true;
      });
    },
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
      reachGeometry.dispose();
      reachMaterial.dispose();
    },
  };
}
