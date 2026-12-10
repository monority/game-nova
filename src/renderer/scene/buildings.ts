import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import {
  computeAccessWarnings,
  computeCauseWarnings,
  computeOverlay,
  type CauseMark,
  type OverlayMode,
  type OverlayTint,
} from "../overlay.js";
import {
  createBuildingMeshes,
  BUILDING_PALETTE,
  type BuildingMaterialCache,
} from "../shapes.js";
import { TILE } from "./grid.js";

const OVERLAY_TINTS: Record<OverlayTint, number> = {
  ok: 0x51cf66,
  warn: 0xd9a44a,
  off: 0x555b66,
};

/** Flat amber plot under a construction site: unlit, so it reads on the dark
 * board at any zoom. Lives only as long as the site (rebuilt each tick). */
const PLOT_COLOR = 0xd9a44a;

/**
 * "Needs a road" sign (Step101, owner request 2026-11-24): an unlit
 * exclamation over the roof, in alarm red, at every zoom. It is the visual
 * half of the access warning — the alert stream says how many, this says
 * which. Buildings top out around 0.7 world units, so the sign stands on that
 * line (0.7): higher, the isometric camera projects it a tile back and it
 * names the building behind.
 */
const ACCESS_COLOR = 0xf2704b;

function accessMarker(): THREE.Group {
  const material = new THREE.MeshBasicMaterial({ color: ACCESS_COLOR });
  const marker = new THREE.Group();
  // Bar and dot stay visibly apart: merged at game zoom they read as a pin,
  // and the mark has to say "!" at a glance. The sign sits on the roof
  // (measured on the real board: at the old height it projected a full tile
  // back and pointed at the empty cell behind the building).
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), material);
  bar.position.y = 0.42;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), material);
  dot.position.y = 0.09;
  marker.add(bar, dot);
  marker.position.y = 0.7;
  return marker;
}

/**
 * One sign per fixable cause (Step164), on the same mast as the road sign but
 * readable by SHAPE first: one bar = no hand, two = no material, three = no
 * tool, and the road keeps the bar-and-dot it already had. Colour alone would
 * fail a colour-blind player and at 1× the bars are a few pixels.
 */
const CAUSE_STYLE: Record<Exclude<CauseMark, "disconnected">, { color: number; bars: number }> = {
  no_workers: { color: 0xd9a44a, bars: 1 },
  insufficient_input: { color: 0xa0a8b6, bars: 2 },
  no_tools: { color: 0xb07ad9, bars: 3 },
};

function causeMarker(bars: number, color: number): THREE.Group {
  const material = new THREE.MeshBasicMaterial({ color });
  const marker = new THREE.Group();
  // A short stem from the roof anchors the sign to its building. Measured on
  // the real board: a cluster floating a whole tile above the roof projects
  // one to two cells BACK under this camera, so the player reads it over the
  // neighbour's roof (or a boulder) — the sign named the wrong building. The
  // stem ends on the roof, and the whole marker stays within ~1.2 units.
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), material);
  stem.position.y = 0.12;
  marker.add(stem);
  for (let i = 0; i < bars; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.26, 0.07), material);
    bar.position.set((i - (bars - 1) / 2) * 0.15, 0.37, 0);
    marker.add(bar);
  }
  marker.position.y = 0.7; // roofs top out around 0.7
  return marker;
}

function plotMarker(): THREE.Mesh {
  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(TILE * 0.92, 0.04, TILE * 0.92),
    new THREE.MeshBasicMaterial({ color: PLOT_COLOR }),
  );
  plot.position.y = 0.02;
  return plot;
}

/**
 * The two things a building's body can say about itself: an overlay tint (which
 * replaces the palette on every material) and a construction ghost (40 % sank
 * into the dark ground and read as "the building did not appear"), with the plot
 * marked in scaffold amber — the cue that survives at any zoom, where opacity
 * alone did not.
 */
function applySiteStyle(
  meshes: THREE.Group,
  tint: OverlayTint | undefined,
  underConstruction: boolean,
): void {
  if (tint !== undefined) {
    const tinted = OVERLAY_TINTS[tint];
    meshes.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        (object.material as THREE.MeshLambertMaterial).color.setHex(tinted);
      }
    });
  }
  if (!underConstruction) return;
  meshes.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      const material = object.material as THREE.MeshLambertMaterial;
      material.transparent = true;
      material.opacity = 0.55;
    }
  });
  meshes.add(plotMarker());
}

export function buildBuildings(
  state: GameState,
  overlayMode: OverlayMode,
  cache: BuildingMaterialCache,
): THREE.Group {
  const group = new THREE.Group();
  const tints = new Map(computeOverlay(state, overlayMode).map((c) => [c.key, c.tint]));
  const accessWarnings = new Set(computeAccessWarnings(state));
  const causeWarnings = new Map(
    (overlayMode === "causes" ? computeCauseWarnings(state) : []).map((mark) => [mark.key, mark.cause]),
  );
  for (const building of Object.values(state.buildings)) {
    const key = `${building.x},${building.y}`;
    const tint = tints.get(key);
    const underConstruction = building.status === "underConstruction";
    const palette = BUILDING_PALETTE[building.type];
    // Tier2: materials mutate for tints/transparency — those buildings
    // keep fresh instances; plain ones share the cache.
    const meshes = createBuildingMeshes(
      building.type,
      palette,
      tint === undefined && !underConstruction ? cache : undefined,
      building.level,
    );
    meshes.position.set((building.x + 0.5) * TILE, 0, (building.y + 0.5) * TILE);
    applySiteStyle(meshes, tint, underConstruction);
    const cause = causeWarnings.get(key);
    if (cause === "disconnected") {
      // The causes mode already draws the road sign for this one; drawing the
      // always-on sign as well would stack two masts on the same roof.
      meshes.add(accessMarker());
    } else {
      if (accessWarnings.has(key)) meshes.add(accessMarker());
      if (cause !== undefined) meshes.add(causeMarker(CAUSE_STYLE[cause].bars, CAUSE_STYLE[cause].color));
    }
    group.add(meshes);
  }
  return group;
}
