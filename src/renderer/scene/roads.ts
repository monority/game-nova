import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import type { AgeAtmosphere } from "../atmosphere.js";
import { TILE } from "./grid.js";

/**
 * Road network rendering (Step043): full-tile plates read as one
 * connected network (no inter-cell gaps), a raised lane stripe adds
 * hierarchy, and colors derive from the age atmosphere — roads join the
 * age's visual chapter (10-VISUAL-DIRECTION §2/§4 readable roads).
 * Two geometries are shared across the whole network per rebuild;
 * disposeGroup's per-mesh dispose is idempotent, so sharing is safe.
 */
export function buildRoads(state: GameState, atmosphere: AgeAtmosphere): THREE.Group {
  const group = new THREE.Group();
  const plateMaterial = new THREE.MeshLambertMaterial({ color: atmosphere.road });
  const laneMaterial = new THREE.MeshLambertMaterial({ color: atmosphere.roadLane });
  const plateGeometry = new THREE.BoxGeometry(TILE, 0.08, TILE);
  const laneGeometry = new THREE.BoxGeometry(TILE * 0.9, 0.02, 0.18);
  for (const road of Object.values(state.roads)) {
    for (const key of road.cells) {
      const { x, y } = parseCellKey(key);
      const plate = new THREE.Mesh(plateGeometry, plateMaterial);
      plate.position.set((x + 0.5) * TILE, 0.04, (y + 0.5) * TILE);
      group.add(plate);
      const lane = new THREE.Mesh(laneGeometry, laneMaterial);
      lane.position.set((x + 0.5) * TILE, 0.09, (y + 0.5) * TILE);
      group.add(lane);
    }
  }
  return group;
}
