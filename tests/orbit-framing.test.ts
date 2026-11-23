import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { frameBoard, type OrbitPose } from "@/renderer/orbit.js";

/**
 * The opening camera must show the WHOLE board, above the control bar.
 *
 * The shipped framing used `radius = board size * 1.1`, which is a guess that
 * ignores perspective: the near edge of a tilted board is much closer to the
 * camera than the far edge, so the near corner always fell off the bottom of
 * the canvas. On the empty board that corner holds the colony centre — the one
 * building a player starts with.
 */

const WORLD = { width: 24, height: 24 };
const VIEW = { width: 1440, height: 900 };
const MARGIN = 0.06;

function pose(): OrbitPose {
  return {
    theta: Math.PI / 4,
    phi: Math.PI / 3.2,
    radius: Math.max(WORLD.width, WORLD.height) * 1.1,
    target: new THREE.Vector3(WORLD.width / 2, 0, WORLD.height / 2),
  };
}

function cameraFor(viewport: { width: number; height: number }): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(50, viewport.width / viewport.height, 0.1, 200);
}

/** Pixel position of a board cell centre, the way the player sees it. */
function place(
  camera: THREE.PerspectiveCamera,
  viewport: { width: number; height: number },
  x: number,
  z: number,
): { x: number; y: number } {
  const projected = new THREE.Vector3(x, 0, z).project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * viewport.width,
    y: (0.5 - projected.y * 0.5) * viewport.height,
  };
}

function corners(
  camera: THREE.PerspectiveCamera,
  viewport: { width: number; height: number },
): Array<{ x: number; y: number }> {
  const edges: Array<[number, number]> = [
    [0, 0],
    [WORLD.width, 0],
    [WORLD.width, WORLD.height],
    [0, WORLD.height],
  ];
  return edges.map(([x, z]) => place(camera, viewport, x, z));
}

describe("opening camera framing", () => {
  it("keeps the four corners inside the canvas, without the control bar", () => {
    const camera = cameraFor(VIEW);
    frameBoard(camera, pose(), WORLD, VIEW);

    const box = corners(camera, VIEW);
    expect(box).toHaveLength(4);
    for (const corner of box) {
      expect(corner.x).toBeGreaterThanOrEqual(VIEW.width * MARGIN - 1);
      expect(corner.x).toBeLessThanOrEqual(VIEW.width * (1 - MARGIN) + 1);
      expect(corner.y).toBeGreaterThanOrEqual(VIEW.height * MARGIN - 1);
      expect(corner.y).toBeLessThanOrEqual(VIEW.height * (1 - MARGIN) + 1);
    }
  });

  it("lifts the board above a control bar inset instead of hiding the near edge", () => {
    const inset = 202; // measured on the shipped shell at 1440x900
    const camera = cameraFor(VIEW);
    frameBoard(camera, pose(), WORLD, VIEW, inset);

    const bandTop = VIEW.height * MARGIN;
    const bandBottom = VIEW.height - inset - VIEW.height * MARGIN;
    const box = corners(camera, VIEW);
    expect(box).toHaveLength(4);
    for (const corner of box) {
      expect(corner.y).toBeGreaterThan(bandTop - 1);
      expect(corner.y).toBeLessThan(bandBottom + 1);
    }
    // The colony centre of the empty scenario: the near corner cell.
    const centre = place(camera, VIEW, 23.5, 23.5);
    expect(centre.y).toBeLessThan(bandBottom);
    // ... and the fit is not a degenerate dot.
    const ys = box.map((c) => c.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan((bandBottom - bandTop) * 0.9 - 1);
  });

  it("fits any viewport, and still hides nothing behind the bar", () => {
    for (const viewport of [
      { width: 1024, height: 768 },
      { width: 1920, height: 1080 },
      { width: 800, height: 600 },
    ]) {
      const inset = Math.round(viewport.height * 0.22);
      const camera = cameraFor(viewport);
      frameBoard(camera, pose(), WORLD, viewport, inset);
      const box = corners(camera, viewport);
      expect(box).toHaveLength(4);
      for (const corner of box) {
        expect(corner.y).toBeGreaterThan(-1);
        expect(corner.y).toBeLessThan(viewport.height - inset + 1);
        expect(corner.x).toBeGreaterThan(-1);
        expect(corner.x).toBeLessThan(viewport.width + 1);
      }
    }
  });

  it("keeps the orbit angles the user sees, so drag and wheel still work", () => {
    const camera = cameraFor(VIEW);
    const before = pose();
    frameBoard(camera, before, WORLD, VIEW, 202);
    expect(before.theta).toBe(Math.PI / 4);
    expect(before.phi).toBe(Math.PI / 3.2);
    // A fitted view stays inside the wheel's own range.
    expect(before.radius).toBeLessThanOrEqual(200);
    expect(before.radius).toBeGreaterThan(5);
  });
});
