import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import type { AgeAtmosphere } from "../atmosphere.js";
import { TILE } from "./grid.js";
import { addMerged } from "./merge.js";

/**
 * Road network rendering (Step043): full-tile plates read as one
 * connected network (no inter-cell gaps), a raised lane stripe adds
 * hierarchy, and colors derive from the age atmosphere — roads join the
 * age's visual chapter (10-VISUAL-DIRECTION §2/§4 readable roads).
 *
 * Step168: the plates and the lanes are merged per material instead of one
 * mesh per cell (10 road cells used to cost 20 draw calls, now 2). The
 * signature still decides when the network is rebuilt.
 */
export function buildRoads(state: GameState, atmosphere: AgeAtmosphere): THREE.Group {
  const group = new THREE.Group();
  const plateMaterial = new THREE.MeshLambertMaterial({ color: atmosphere.road });
  const laneMaterial = new THREE.MeshLambertMaterial({ color: atmosphere.roadLane });
  const plateGeometry = new THREE.BoxGeometry(TILE, 0.08, TILE);
  const laneGeometry = new THREE.BoxGeometry(TILE * 0.9, 0.02, 0.18);
  const plates: THREE.BufferGeometry[] = [];
  const lanes: THREE.BufferGeometry[] = [];
  for (const road of Object.values(state.roads)) {
    for (const key of road.cells) {
      const { x, y } = parseCellKey(key);
      const plate = plateGeometry.clone();
      plate.translate((x + 0.5) * TILE, 0.04, (y + 0.5) * TILE);
      plates.push(plate);
      const lane = laneGeometry.clone();
      lane.translate((x + 0.5) * TILE, 0.09, (y + 0.5) * TILE);
      lanes.push(lane);
    }
  }
  plateGeometry.dispose();
  laneGeometry.dispose();
  addMerged(group, plates, plateMaterial);
  addMerged(group, lanes, laneMaterial);
  return group;
}
