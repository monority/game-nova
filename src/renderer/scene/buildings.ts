import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { computeOverlay, type OverlayMode, type OverlayTint } from "../overlay.js";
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

function plotMarker(): THREE.Mesh {
  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(TILE * 0.92, 0.04, TILE * 0.92),
    new THREE.MeshBasicMaterial({ color: PLOT_COLOR }),
  );
  plot.position.y = 0.02;
  return plot;
}

export function buildBuildings(
  state: GameState,
  overlayMode: OverlayMode,
  cache: BuildingMaterialCache,
): THREE.Group {
  const group = new THREE.Group();
  const tints = new Map(computeOverlay(state, overlayMode).map((c) => [c.key, c.tint]));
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
    );
    meshes.position.set((building.x + 0.5) * TILE, 0, (building.y + 0.5) * TILE);

    if (tint !== undefined) {
      // overlay tint replaces the palette on every material of the building
      const tinted = OVERLAY_TINTS[tint];
      meshes.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          (object.material as THREE.MeshLambertMaterial).color.setHex(tinted);
        }
      });
    }
    if (underConstruction) {
      // A site, not a building: the body keeps its type colour but turns into a
      // ghost (40 % sank into the dark ground and read as "the building did not
      // appear"), and the plot underneath is marked in scaffold amber — the cue
      // that survives at any zoom, where opacity alone did not.
      meshes.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          const material = object.material as THREE.MeshLambertMaterial;
          material.transparent = true;
          material.opacity = 0.55;
        }
      });
      meshes.add(plotMarker());
    }
    group.add(meshes);
  }
  return group;
}
