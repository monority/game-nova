import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import type { OverlayMode } from "./overlay.js";
import { ageAtmosphere } from "./atmosphere.js";
import type { BuildingMaterialCache } from "./shapes.js";
import { createOrbitControls, syncCameraToOrbit } from "./orbit.js";
import { TILE } from "./scene/grid.js";
import { disposeGroup, rebuildGroup } from "./scene/groups.js";
import { buildTerrain } from "./scene/terrain.js";
import { buildDeposits } from "./scene/deposits.js";
import { buildRoads } from "./scene/roads.js";
import { buildBuildings } from "./scene/buildings.js";
import { sceneSignatures } from "./scene/signature.js";

/**
 * Presentation layer (ADR-001): the renderer consumes simulation state
 * and never mutates it. The scene is rebuilt from canonical state on
 * update() — called once per simulation tick, not per frame.
 */

/** Profiling counters (Step027): render cost + allocation steady-state. */
export interface PerfStats {
  drawCalls: number;
  geometries: number;
  textures: number;
  programs: number;
  triangles: number;
  /** update() invocations since boot. */
  updateCount: number;
  /** Wall time of the most recent update() (mesh rebuild). */
  lastUpdateMs: number;
  /** Mean update() wall time across all invocations. */
  avgUpdateMs: number;
}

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
  /** Profiling counters (Step027): render cost + allocation steady-state. */
  perfStats(): PerfStats;
  /** Re-frame the whole board above `bottomInset` px of chrome (control bar). */
  frameBoard(bottomInset: number): void;
  /** Orbit camera facts (Step060): lets diagnostics judge framing without pixels. */
  cameraView(): CameraView;
  dispose(): void;
}

export function createRenderer(container: HTMLElement, state: GameState): Renderer {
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
  const directional = new THREE.DirectionalLight(0xfff2df, 1.15);
  directional.position.set(10, 18, 8);
  scene.add(directional);

  // --- static terrain -----------------------------------------------------
  const staticGroup = buildTerrain(state);
  scene.add(staticGroup);

  // --- dynamic groups (rebuilt per tick) ----------------------------------
  const buildingGroup = new THREE.Group();
  const roadGroup = new THREE.Group();
  const depositGroup = new THREE.Group();
  scene.add(buildingGroup, roadGroup, depositGroup);

  // Tier2: shared plain building materials survive per-tick rebuilds
  // (tinted/under-construction buildings still get fresh instances).
  const buildingMaterialCache: BuildingMaterialCache = new Map();

  // --- hover highlight (single reusable mesh, never rebuilt) --------------
  const hoverMaterial = new THREE.MeshBasicMaterial({
    color: 0x44ff88,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const hoverMesh = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.95, 0.08, TILE * 0.95), hoverMaterial);
  hoverMesh.visible = false;
  scene.add(hoverMesh);

  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function pickCell(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    const x = Math.floor(hit.x / TILE);
    const y = Math.floor(hit.z / TILE);
    if (x < 0 || y < 0 || x >= state.world.width || y >= state.world.height) return null;
    return { x, y };
  }

  function setHover(cell: { x: number; y: number } | null, valid: boolean): void {
    if (!cell) {
      hoverMesh.visible = false;
      return;
    }
    hoverMaterial.color.setHex(valid ? 0x44ff88 : 0xff4455);
    hoverMesh.position.set((cell.x + 0.5) * TILE, 0.05, (cell.y + 0.5) * TILE);
    hoverMesh.visible = true;
  }

  let overlayMode: OverlayMode = "none";

  // Step027 profiling instrumentation: update() rebuilds all meshes per
  // tick; these counters expose the cost and the allocation steady-state.
  let updateCount = 0;
  let updateMsTotal = 0;
  let lastUpdateMs = 0;
  /**
   * Signature of what each dynamic group currently shows (Step105). A tick that
   * changes nothing visible skips that group's rebuild; the first update always
   * runs because the signatures start empty.
   */
  let lastBuildings = "";
  let lastRoads = "";
  let lastDeposits = "";

  function perfStats(): PerfStats {
    const info = renderer.info;
    return {
      drawCalls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      triangles: info.render.triangles,
      updateCount,
      lastUpdateMs,
      avgUpdateMs: updateCount > 0 ? updateMsTotal / updateCount : 0,
    };
  }

  function update(current: GameState): void {
    const started = performance.now();
    // age atmosphere (Step041): each age is a visible chapter; palettes
    // live in the pure, unit-tested atmosphere.ts mapping.
    const atmosphere = ageAtmosphere(current.age);
    (scene.fog as THREE.Fog).color.setHex(atmosphere.fog);
    (scene.background as THREE.Color).setHex(atmosphere.background);
    directional.color.setHex(atmosphere.directional);

    // Step105: rebuild only what a viewer could notice, group by group (see
    // scene/signature.ts). A deposit shrinking no longer rebuilds the colony.
    const signatures = sceneSignatures(current, overlayMode);
    if (signatures.roads !== lastRoads) {
      rebuildGroup(roadGroup, current, (s) => buildRoads(s, atmosphere));
      lastRoads = signatures.roads;
    }
    if (signatures.deposits !== lastDeposits) {
      rebuildGroup(depositGroup, current, (s) => buildDeposits(s));
      lastDeposits = signatures.deposits;
    }
    if (signatures.buildings !== lastBuildings) {
      rebuildGroup(buildingGroup, current, (s) => buildBuildings(s, overlayMode, buildingMaterialCache));
      lastBuildings = signatures.buildings;
    }

    lastUpdateMs = performance.now() - started;
    updateCount += 1;
    updateMsTotal += lastUpdateMs;
  }

  function setOverlay(mode: OverlayMode): void {
    if (overlayMode === mode) return;
    overlayMode = mode;
    update(state);
  }

  function renderLoop(): void {
    orbit.apply();
    renderer.render(scene, camera);
    frameHandle = requestAnimationFrame(renderLoop);
  }
  let frameHandle = requestAnimationFrame(renderLoop);

  function dispose(): void {
    cancelAnimationFrame(frameHandle);
    resizeObserver.disconnect();
    orbit.detach();
    disposeGroup(staticGroup);
    disposeGroup(buildingGroup);
    disposeGroup(roadGroup);
    disposeGroup(depositGroup);
    // Tier1: the hover mesh lives outside the rebuilt groups — dispose its
    // resources explicitly so repeated load cycles do not leak them.
    hoverMesh.geometry.dispose();
    hoverMaterial.dispose();
    // Tier2: shared building materials outlive rebuilds — dispose with the renderer.
    for (const material of buildingMaterialCache.values()) material.dispose();
    buildingMaterialCache.clear();
    renderer.dispose();
    renderer.domElement.remove();
  }

  update(state);

  function cameraView(): CameraView {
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

  function frameBoard(bottomInset: number): void {
    orbit.frame(bottomInset);
    orbit.apply();
  }

  return { update, frameBoard, setOverlay, currentOverlay: () => overlayMode, pickCell, setHover, dispose, perfStats, cameraView };
}

