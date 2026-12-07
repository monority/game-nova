import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { createOrbitControls, syncCameraToOrbit } from "./orbit.js";

/**
 * The fixed equipment of the 3D view (Step162 split out of `renderer.ts`):
 * scene, camera, WebGL renderer, the resize observer and the three lights.
 * It owns no simulation state and no scene content — `renderer.ts` adds the
 * terrain, the rebuilt groups and the hover mesh on top of it.
 */
interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  orbit: ReturnType<typeof createOrbitControls>;
  /** The sun: its colour follows the age atmosphere on every update. */
  sun: THREE.DirectionalLight;
  dispose(): void;
}

export function createStage(container: HTMLElement, state: GameState): Stage {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.Fog(0x0b0e14, 34, 95);

  const camera = new THREE.PerspectiveCamera(
    50,
    container.clientWidth / container.clientHeight,
    0.1,
    200,
  );
  const orbit = createOrbitControls(camera, container, state);
  syncCameraToOrbit(camera, orbit);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  // Tier1: keep the canvas aspect-correct when the container resizes
  // (window resize, layout change). Single observer, torn down in dispose().
  const resizeObserver = new ResizeObserver(() => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return; // hidden container: keep last size
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  });
  resizeObserver.observe(container);

  scene.add(new THREE.HemisphereLight(0x9db4d6, 0x1d2b24, 0.75));
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const sun = new THREE.DirectionalLight(0xfff2df, 1.15);
  sun.position.set(10, 18, 8);
  scene.add(sun);

  return {
    scene,
    camera,
    renderer,
    orbit,
    sun,
    dispose(): void {
      resizeObserver.disconnect();
      orbit.detach();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
