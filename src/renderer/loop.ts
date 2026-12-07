import type * as THREE from "three";

/**
 * The frame loop (Step163, out of `renderer.ts`): apply the orbit camera, draw,
 * ask for the next frame. It advances nothing — the simulation ticks on its own
 * clock, and this only repaints.
 */
export function startFrameLoop(
  orbit: { apply(): void },
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): () => void {
  let handle = 0;
  const frame = (): void => {
    orbit.apply();
    renderer.render(scene, camera);
    handle = requestAnimationFrame(frame);
  };
  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
