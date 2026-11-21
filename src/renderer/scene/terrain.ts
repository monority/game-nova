import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import { TILE } from "./grid.js";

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
  for (let y = 0; y < state.world.height; y++) {
    for (let x = 0; x < state.world.width; x++) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(TILE * 0.98, 0.02, TILE * 0.98),
        (x + y) % 2 === 0 ? lightTile : darkTile,
      );
      plate.position.set((x + 0.5) * TILE, 0.015, (y + 0.5) * TILE);
      group.add(plate);
    }
  }

  const blockedMaterial = new THREE.MeshLambertMaterial({ color: 0x39424d });
  for (const key of Object.keys(state.world.blockedCells)) {
    const { x, y } = parseCellKey(key);
    const rock = new THREE.Mesh(
      new THREE.BoxGeometry(TILE, 0.45, TILE),
      blockedMaterial,
    );
    rock.position.set((x + 0.5) * TILE, 0.22, (y + 0.5) * TILE);
    group.add(rock);
  }
  return group;
}
