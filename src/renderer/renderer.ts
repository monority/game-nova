
import type * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import type { OrbitPose } from "./orbit.js";
import type { OverlayMode } from "./overlay.js";
import type { BuildingMaterialCache } from "./shapes.js";
import { createStage } from "./stage.js";
import { createHover } from "./hover.js";
import { createSceneContent } from "./content.js";
import { createPicker } from "./picking.js";
import { startFrameLoop } from "./loop.js";
import { createPerfCounters, type PerfStats } from "./perf.js";

/**
 * Presentation layer (ADR-001): the renderer consumes simulation state
 * and never mutates it. The scene is rebuilt from canonical state on
 * update() — called once per simulation tick, not per frame.
 *
 * Step162: the fixed equipment lives in `stage.ts` (scene, camera, WebGL
 * renderer, resize, lights) and the hover mesh in `hover.ts`.
 * Step163: the rebuilt content (`content.ts`), the picking (`picking.ts`), the
 * frame loop (`loop.ts`) and the counters (`perf.ts`) left too — this file
 * composes them and owns the overlay, which is the only mutable choice left.
 */

export type { PerfStats } from "./perf.js";

/** Camera facts for diagnostics (framing evaluation without reading pixels). */
export interface CameraView {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  radius: number;
  phi: number;
  theta: number;
  fov: number;
  aspect: number;
  /** Pixels the frustum is lifted for the chrome (frameBoard): a screen-space
   * shift, so diagnostics can rebuild the projection the player sees. */
  offsetY: number;
}

export interface Renderer {
  update(state: GameState): void;
  /** Active analysis overlay (recolors buildings on the next update). */
  setOverlay(mode: OverlayMode): void;
  /** Currently applied overlay (diagnostics + post-load consistency). */
  currentOverlay(): OverlayMode;
  /** Screen point → terrain cell (or null when off-grid). */
  pickCell(clientX: number, clientY: number): { x: number; y: number } | null;
  /** Hover feedback: highlight a cell green/red per placement validity. */
  setHover(cell: { x: number; y: number } | null, valid: boolean): void;
  /** Trace the cells a selected post will work (hut reach). */
  setReach(cells: ReadonlyArray<{ x: number; y: number }> | null): void;
  /** Profiling counters (Step027): render cost + allocation steady-state. */
  perfStats(): PerfStats;
  /** Re-frame the whole board above `bottomInset` px of chrome (control bar). */
  frameBoard(bottomInset: number): void;
  /** Orbit camera facts (Step060): lets diagnostics judge framing without pixels. */
  cameraView(): CameraView;
  dispose(): void;
}

/** The camera facts the diagnostics read, without a pixel (Step060). */
function cameraViewOf(camera: THREE.PerspectiveCamera, orbit: OrbitPose): CameraView {
  return {
    position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    target: { x: orbit.target.x, y: orbit.target.y, z: orbit.target.z },
    radius: orbit.radius,
    phi: orbit.phi,
    theta: orbit.theta,
    fov: camera.fov,
    aspect: camera.aspect,
    offsetY: camera.view?.offsetY ?? 0,
  };
}

export function createRenderer(container: HTMLElement, state: GameState): Renderer {
  const stage = createStage(container, state);
  const { scene, camera, renderer, orbit } = stage;

  // Tier2: shared plain building materials survive per-tick rebuilds
  // (tinted/under-construction buildings still get fresh instances).
  const buildingMaterialCache: BuildingMaterialCache = new Map();
  const content = createSceneContent(scene, stage.sun, buildingMaterialCache, state);

  const hover = createHover();
  scene.add(hover.mesh);
  scene.add(hover.reachGroup);

  const pickCell = createPicker(camera, renderer.domElement, () => state.world);
  const perf = createPerfCounters();

  let overlayMode: OverlayMode = "none";

  function update(current: GameState): void {
    const started = performance.now();
    content.update(current, overlayMode);
    perf.record(performance.now() - started);
  }

  function setOverlay(mode: OverlayMode): void {
    if (overlayMode === mode) return;
    overlayMode = mode;
    update(state);
  }

  const stopFrameLoop = startFrameLoop(orbit, renderer, scene, camera);

  update(state);

  return {
    update,
    frameBoard(bottomInset: number): void {
      orbit.frame(bottomInset);
      orbit.apply();
    },
    setOverlay,
    currentOverlay: () => overlayMode,
    pickCell,
    setHover: hover.set,
    setReach: hover.setReach,
    dispose(): void {
      stopFrameLoop();
      content.dispose();
      hover.dispose();
      stage.dispose();
    },
    perfStats: () => perf.stats(renderer.info),
    cameraView: () => cameraViewOf(camera, orbit),
  };
}
