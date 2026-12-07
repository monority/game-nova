import * as THREE from "three";
import { TILE } from "./scene/grid.js";

/**
 * Screen point → terrain cell (Step163, out of `renderer.ts`): one ray against
 * the ground plane, then a bounds check against the world the caller reports.
 * Off-grid and out-of-bounds are both `null` — the pointer touched nothing the
 * game can name.
 */
export function createPicker(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLCanvasElement,
  worldOf: () => { width: number; height: number },
): (clientX: number, clientY: number) => { x: number; y: number } | null {
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();

  return (clientX, clientY) => {
    const rect = domElement.getBoundingClientRect();
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    const x = Math.floor(hit.x / TILE);
    const y = Math.floor(hit.z / TILE);
    const world = worldOf();
    if (x < 0 || y < 0 || x >= world.width || y >= world.height) return null;
    return { x, y };
  };
}
