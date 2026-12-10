import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";

/**
 * Orbit camera input (drag rotate, wheel zoom, right-drag pan).
 * Presentation-only: the world is read once for the initial framing and
 * never mutated.
 */

/** Everything the projection needs: the pose, without the input wiring. */
export interface OrbitPose {
  theta: number;
  phi: number;
  radius: number;
  target: THREE.Vector3;
}

interface OrbitState extends OrbitPose {
  /** Re-fit the whole board on screen, leaving `bottomInset` px of chrome clear. */
  frame(bottomInset?: number): void;
  detach(): void;
  apply(): void;
}

const MIN_RADIUS = 5;
/** Shared by the fit and the wheel: a fitted view must stay reachable by hand. */
const MAX_RADIUS = 200;
/** Breathing room left around the board, as a fraction of the canvas. */
const FIT_MARGIN = 0.06;
const FIT_ITERATIONS = 40;

/** What a drag is doing, and where the pointer was on the last move. */
interface Drag {
  mode: "rotate" | "pan" | null;
  lastX: number;
  lastY: number;
}

/**
 * The five pointer gestures of the orbit, attached once. Returns the detach
 * thunk, so the caller owns the lifetime and no listener outlives the view.
 */
function attachOrbitHandlers(
  container: HTMLElement,
  orbit: OrbitState,
  drag: Drag,
): () => void {
  const onDown = (event: PointerEvent): void => {
    drag.mode = event.button === 2 ? "pan" : "rotate";
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  };
  const onMove = (event: PointerEvent): void => {
    if (!drag.mode) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (drag.mode === "rotate") {
      orbit.theta -= dx * 0.005;
      orbit.phi = clamp(orbit.phi - dy * 0.005, 0.15, Math.PI / 2.05);
      return;
    }
    const panScale = orbit.radius * 0.0016;
    const sin = Math.sin(orbit.theta);
    const cos = Math.cos(orbit.theta);
    orbit.target.x -= (dx * cos - dy * sin) * panScale;
    orbit.target.z -= (-dx * sin - dy * cos) * panScale;
  };
  const onUp = (): void => {
    drag.mode = null;
  };
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    orbit.radius = clamp(orbit.radius * (1 + Math.sign(event.deltaY) * 0.1), MIN_RADIUS, MAX_RADIUS);
  };
  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  container.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  container.addEventListener("wheel", onWheel, { passive: false });
  container.addEventListener("contextmenu", onContextMenu);
  return () => {
    container.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    container.removeEventListener("wheel", onWheel);
    container.removeEventListener("contextmenu", onContextMenu);
  };
}

export function createOrbitControls(
  camera: THREE.PerspectiveCamera,
  container: HTMLElement,
  state: GameState,
): OrbitState {
  const target = new THREE.Vector3(state.world.width / 2, 0, state.world.height / 2);
  const viewport = (): { width: number; height: number } => ({
    width: container.clientWidth,
    height: container.clientHeight,
  });
  const drag: Drag = { mode: null, lastX: 0, lastY: 0 };
  let detachHandlers = (): void => {};
  const orbit: OrbitState = {
    theta: Math.PI / 4,
    phi: Math.PI / 3.2,
    radius: Math.max(state.world.width, state.world.height) * 1.1,
    target,
    frame: (bottomInset = 0) => frameBoard(camera, orbit, state.world, viewport(), bottomInset),
    detach: () => detachHandlers(),
    apply: () => syncCameraToOrbit(camera, orbit),
  };

  detachHandlers = attachOrbitHandlers(container, orbit, drag);
  // Frame the whole board (no chrome measured yet: the UI mounts after the
  // renderer, and boot re-frames with the control bar's height).
  orbit.frame();

  return orbit;
}

export function syncCameraToOrbit(
  camera: THREE.PerspectiveCamera,
  orbit: OrbitPose,
): void {
  camera.position.set(
    orbit.target.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.target.y + orbit.radius * Math.cos(orbit.phi),
    orbit.target.z + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta),
  );
  camera.lookAt(orbit.target.x, 0, orbit.target.z);
}

/**
 * Frame the whole board, then lift it clear of the chrome at the bottom.
 *
 * Both unknowns are solved on the projection itself (project the four ground
 * corners, read their pixel box, correct) instead of a closed form: on a tilted
 * board the near edge is far closer to a perspective camera than the far edge,
 * so the diamond is asymmetric and a "radius = board size" guess always pushes
 * the near corner off screen. The vertical offset is the second solve: a
 * frustum shift (see `lift` below) puts the board on the band the chrome
 * leaves visible, where the orbit itself stays aimed at the board centre.
 */
/**
 * Pixel box of the board's ground quad, for the current pose: the camera is
 * synced first, because a projection of a stale matrix is not a measurement.
 */
function boardBounds(
  camera: THREE.PerspectiveCamera,
  orbit: OrbitPose,
  corners: readonly THREE.Vector3[],
  viewport: { width: number; height: number },
): { width: number; height: number; centerY: number } {
  syncCameraToOrbit(camera, orbit);
  camera.updateMatrixWorld();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const corner of corners) {
    const projected = corner.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * viewport.width;
    const y = (0.5 - projected.y * 0.5) * viewport.height;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { width: maxX - minX, height: maxY - minY, centerY: (minY + maxY) / 2 };
}

export function frameBoard(
  camera: THREE.PerspectiveCamera,
  orbit: OrbitPose,
  world: { width: number; height: number },
  viewport: { width: number; height: number },
  bottomInset = 0,
): void {
  if (viewport.width <= 0 || viewport.height <= 0) return;
  const marginY = viewport.height * FIT_MARGIN;
  const band = {
    left: viewport.width * FIT_MARGIN,
    right: viewport.width * (1 - FIT_MARGIN),
    top: marginY,
    bottom: viewport.height - bottomInset - marginY,
  };
  const bandWidth = band.right - band.left;
  const bandHeight = band.bottom - band.top;
  if (bandWidth <= 1 || bandHeight <= 1) return;
  const bandCenterY = (band.top + band.bottom) / 2;

  const corners = [
    [0, 0],
    [world.width, 0],
    [world.width, world.height],
    [0, world.height],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));

  const bounds = () => boardBounds(camera, orbit, corners, viewport);

  orbit.target.set(world.width / 2, 0, world.height / 2);
  // Start well outside the board: a corner behind the camera projects to
  // nonsense, and the solve would chase it.
  orbit.radius = clamp(Math.max(world.width, world.height) * 3, MIN_RADIUS, MAX_RADIUS);

  // A view offset translates the frustum without moving the camera: the board
  // is lifted by exactly the pixels the chrome takes, with no distortion and
  // with the orbit still pivoting on the board centre. (Moving the target
  // instead pulls the camera over the near edge and fisheyes the board.)
  let lift = 0;
  const applyLift = () => {
    camera.setViewOffset(viewport.width, viewport.height, 0, lift, viewport.width, viewport.height);
    camera.updateProjectionMatrix();
  };

  for (let i = 0; i < FIT_ITERATIONS; i++) {
    applyLift();
    const box = bounds();
    const overflow = Math.max(box.width / bandWidth, box.height / bandHeight);
    orbit.radius = clamp(orbit.radius * (1 + 0.5 * (overflow - 1)), MIN_RADIUS, MAX_RADIUS);
    // One pixel of lift is one pixel of lift: the correction is exact.
    const low = box.centerY - bandCenterY;
    if (Math.abs(overflow - 1) < 0.002 && Math.abs(low) < 0.5) break;
    lift += low;
  }
  applyLift();
  bounds(); // leave the camera on the fitted pose
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
