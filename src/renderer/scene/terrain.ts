import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import { TILE } from "./grid.js";
import { addMerged } from "./merge.js";

/**
 * The board's static floor (Step168). It used to be one mesh per cell — 576
 * checker plates plus 32 rocks on the shipped 24×24 board, i.e. 609 of the 639
 * draw calls the opening scene issued (95 %). Nothing about it moves after
 * boot, so the plates are merged per material and the rocks into one mesh:
 * four draw calls instead of 609, same pixels.
 */
export function buildTerrain(state: GameState): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(state.world.width * TILE, 0.1, state.world.height * TILE),
    new THREE.MeshLambertMaterial({ color: 0x22352c }),
  );
  ground.position.set((state.world.width * TILE) / 2, -0.05, (state.world.height * TILE) / 2);
  group.add(ground);

  // subtle checker variation for tile readability (deterministic)
  const lightTile = new THREE.MeshLambertMaterial({ color: 0x273b30 });
  const darkTile = new THREE.MeshLambertMaterial({ color: 0x1f2f27 });
  const plate = new THREE.BoxGeometry(TILE * 0.98, 0.02, TILE * 0.98);
  const light: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const geometry = plate.clone();
      geometry.translate((x + 0.5) * TILE, 0.015, (y + 0.5) * TILE);
      ((x + y) % 2 === 0 ? light : dark).push(geometry);
    }
  }
  plate.dispose();
  addMerged(group, light, lightTile);
  addMerged(group, dark, darkTile);

  const blockedMaterial = new THREE.MeshLambertMaterial({ color: 0x39424d });
  const rock = new THREE.BoxGeometry(TILE, 0.45, TILE);
  const rocks: THREE.BufferGeometry[] = [];
  for (const key of Object.keys(state.world.blockedCells)) {
    const { x, y } = parseCellKey(key);
    const geometry = rock.clone();
    geometry.translate((x + 0.5) * TILE, 0.22, (y + 0.5) * TILE);
    rocks.push(geometry);
  }
  rock.dispose();
  addMerged(group, rocks, blockedMaterial);
  return group;
}
