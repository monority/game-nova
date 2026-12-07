import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import type { OverlayMode } from "./overlay.js";
import { ageAtmosphere } from "./atmosphere.js";
import type { BuildingMaterialCache } from "./shapes.js";
import { disposeGroup, rebuildGroup } from "./scene/groups.js";
import { buildTerrain } from "./scene/terrain.js";
import { buildDeposits } from "./scene/deposits.js";
import { buildRoads } from "./scene/roads.js";
import { buildBuildings } from "./scene/buildings.js";
import { sceneSignatures } from "./scene/signature.js";

/**
 * What the renderer rebuilds (Step163, out of `renderer.ts`): the static
 * terrain, the three dynamic groups, their visibility signatures, and the age
 * atmosphere. The renderer keeps the stage and the clock; this keeps the
 * content, so the two no longer share one 159-line function.
 */
export function createSceneContent(
  scene: THREE.Scene,
  sun: THREE.DirectionalLight,
  buildingMaterialCache: BuildingMaterialCache,
  initialState: GameState,
): {
  update(state: GameState, overlayMode: OverlayMode): void;
  dispose(): void;
} {
  // --- static terrain -----------------------------------------------------
  const staticGroup = buildTerrain(initialState);
  scene.add(staticGroup);

  // --- dynamic groups (rebuilt per tick) ----------------------------------
  const buildingGroup = new THREE.Group();
  const roadGroup = new THREE.Group();
  const depositGroup = new THREE.Group();
  scene.add(buildingGroup, roadGroup, depositGroup);

  /**
   * Signature of what each dynamic group currently shows (Step105). A tick that
   * changes nothing visible skips that group's rebuild; the first update always
   * runs because the signatures start empty.
   */
  let lastBuildings = "";
  let lastRoads = "";
  let lastDeposits = "";

  function update(state: GameState, overlayMode: OverlayMode): void {
    // age atmosphere (Step041): each age is a visible chapter; palettes
    // live in the pure, unit-tested atmosphere.ts mapping.
    const atmosphere = ageAtmosphere(state.age);
    (scene.fog as THREE.Fog).color.setHex(atmosphere.fog);
    (scene.background as THREE.Color).setHex(atmosphere.background);
    sun.color.setHex(atmosphere.directional);

    // Step105: rebuild only what a viewer could notice, group by group (see
    // scene/signature.ts). A deposit shrinking no longer rebuilds the colony.
    const signatures = sceneSignatures(state, overlayMode);
    if (signatures.roads !== lastRoads) {
      rebuildGroup(roadGroup, state, (s) => buildRoads(s, atmosphere));
      lastRoads = signatures.roads;
    }
    if (signatures.deposits !== lastDeposits) {
      rebuildGroup(depositGroup, state, (s) => buildDeposits(s));
      lastDeposits = signatures.deposits;
    }
    if (signatures.buildings !== lastBuildings) {
      rebuildGroup(buildingGroup, state, (s) =>
        buildBuildings(s, overlayMode, buildingMaterialCache),
      );
      lastBuildings = signatures.buildings;
    }
  }

  function dispose(): void {
    disposeGroup(staticGroup);
    disposeGroup(buildingGroup);
    disposeGroup(roadGroup);
    disposeGroup(depositGroup);
    // Tier2: shared building materials outlive rebuilds — dispose with the scene.
    for (const material of buildingMaterialCache.values()) material.dispose();
    buildingMaterialCache.clear();
  }

  return { update, dispose };
}
