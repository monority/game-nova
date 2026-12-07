import * as THREE from "three";
import type { BuildingType } from "@/content/buildings.js";

/**
 * Parametric building silhouettes (docs/game/10-VISUAL-DIRECTION.md §3:
 * "Buildings should be readable by silhouette and function"). Pure
 * geometry assembly — no simulation logic, no canonical state.
 *
 * Step163: one builder per type, in a record the type keys require, so a new
 * building cannot ship without a silhouette and no builder is a 119-line
 * switch.
 */

interface BuildingPalette {
  /** Primary body color. */
  body: number;
  /** Accent color (roofs, details). */
  accent: number;
}

/**
 * Renderer-owned map of shared plain materials (Tier2): keyed by
 * `slot:color`, created lazily. Only plain (untinted, opaque) materials
 * may live here — overlay tints and under-construction transparency
 * mutate material state, so those keep per-building instances.
 */
export type BuildingMaterialCache = Map<string, THREE.MeshLambertMaterial>;

const CACHED_FLAG = "novaCached";

/** True when the material came from a shared cache (must not be disposed per rebuild). */
export function isCachedMaterial(material: THREE.Material): boolean {
  return material.userData[CACHED_FLAG] === true;
}

export const BUILDING_PALETTE: Record<BuildingType, BuildingPalette> = {
  residence: { body: 0x3f6fa8, accent: 0x6fb3e0 },
  gatheringHut: { body: 0x7a5c3a, accent: 0xc8a165 },
  farm: { body: 0x5c8a4e, accent: 0x9fce7a },
  well: { body: 0x4d8a99, accent: 0x9fd8e8 },
  workshop: { body: 0xa06a38, accent: 0xd98e4a },
  lumberCamp: { body: 0x6e5741, accent: 0x9c7f56 },
  quarry: { body: 0x7c828c, accent: 0xb0b8c4 },
  park: { body: 0x3f7a44, accent: 0x6dbf6a },
  warehouse: { body: 0x6b5a8a, accent: 0xa890c8 },
  colonyCenter: { body: 0x8a9455, accent: 0xd6e07a },
};

/** What a builder may use: the two materials, a positioner, and the group. */
interface Parts {
  group: THREE.Group;
  body: THREE.Material;
  accent: THREE.Material;
  add(mesh: THREE.Mesh, x: number, y: number, z: number): void;
}

function createParts(palette: BuildingPalette, cache?: BuildingMaterialCache): Parts {
  const material = (slot: "body" | "accent", color: number): THREE.MeshLambertMaterial => {
    if (!cache) return new THREE.MeshLambertMaterial({ color });
    const key = `${slot}:${color}`;
    let cached = cache.get(key);
    if (!cached) {
      cached = new THREE.MeshLambertMaterial({ color });
      cached.userData[CACHED_FLAG] = true;
      cache.set(key, cached);
    }
    return cached;
  };
  const group = new THREE.Group();
  return {
    group,
    body: material("body", palette.body),
    accent: material("accent", palette.accent),
    add(mesh, x, y, z) {
      mesh.position.set(x, y, z);
      group.add(mesh);
    },
  };
}

/**
 * Residence level (Step104). Only houses read it: a house that sleeps three
 * people must not look like one that sleeps one, or the whole ladder is
 * invisible on the board and the player has to open panels to see their own
 * progress.
 */
function residence(parts: Parts, level: number): void {
  // One storey per level: the silhouette carries the housing the panel also
  // states, so an upgraded street reads at a glance and the roof line is the
  // progress bar.
  const storeys = Math.max(1, Math.min(level, 3));
  const height = 0.26 + 0.14 * storeys;
  parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, height, 0.62), parts.body), 0, height / 2, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.32, 4), parts.accent);
  roof.rotation.y = Math.PI / 4;
  parts.add(roof, 0, height + 0.16, 0);
  if (storeys > 1) {
    // chimney: the cue that survives a top-down view at game zoom
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), parts.accent);
    parts.add(chimney, 0.2, height + 0.02, -0.18);
  }
}

const BUILDERS: Record<BuildingType, (parts: Parts, level: number) => void> = {
  residence,
  farm: (parts) => {
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.18, 0.55), parts.body), -0.05, 0.09, 0.08);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 8), parts.accent);
    parts.add(silo, 0.28, 0.21, -0.22);
  },
  gatheringHut: (parts) => {
    // a lean-to with a basket: reads as "food from the land", not as a farm
    parts.add(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 5), parts.body), 0, 0.17, 0);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.16, 8), parts.accent);
    parts.add(basket, 0.24, 0.36, 0.12);
  },
  well: (parts) => {
    parts.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 10), parts.body), 0, 0.15, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 6), parts.accent);
    parts.add(roof, 0, 0.42, 0);
  },
  workshop: (parts) => {
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.6), parts.body), -0.04, 0.21, 0);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), parts.accent);
    parts.add(chimney, 0.22, 0.5, -0.15);
  },
  lumberCamp: (parts) => {
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.4), parts.body), -0.08, 0.11, 0);
    for (const z of [0.12, -0.1]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 8), parts.accent);
      log.rotation.z = Math.PI / 2;
      parts.add(log, 0.1, 0.36, z);
    }
  },
  quarry: (parts) => {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.2, 0.24, 8), parts.body);
    parts.add(pit, 0, 0.12, 0);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14), parts.accent);
    parts.add(rock, 0.2, 0.34, 0.18);
  },
  colonyCenter: (parts) => {
    parts.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 8), parts.body), 0, 0.11, 0);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), parts.accent);
    parts.add(crystal, 0, 0.52, 0);
  },
  park: (parts) => {
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.8), parts.body), 0, 0.03, 0);
    const tree1 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 7), parts.accent);
    parts.add(tree1, -0.18, 0.28, -0.14);
    const tree2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 7), parts.accent);
    parts.add(tree2, 0.16, 0.22, 0.12);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), parts.body);
    parts.add(trunk, -0.18, 0.1, -0.14);
  },
  warehouse: (parts) => {
    // storage depot: low hall plus stacked crates (Step031 identity).
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 0.55), parts.body), 0, 0.17, 0.05);
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), parts.accent), -0.15, 0.45, 0);
    parts.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), parts.accent), 0.18, 0.43, 0.1);
  },
};

export function createBuildingMeshes(
  type: BuildingType,
  palette: BuildingPalette,
  cache?: BuildingMaterialCache,
  level = 1,
): THREE.Group {
  const parts = createParts(palette, cache);
  BUILDERS[type](parts, level);
  return parts.group;
}
