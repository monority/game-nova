import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { isCachedMaterial } from "../shapes.js";

export function rebuildGroup(
  group: THREE.Group,
  state: GameState,
  build: (state: GameState) => THREE.Group,
): void {
  disposeGroup(group);
  const rebuilt = build(state);
  for (const child of rebuilt.children) {
    group.add(child);
  }
  rebuilt.clear();
}

export function disposeGroup(group: THREE.Group): void {
  // Step027: dispose BEFORE detaching — traversing after group.remove()
  // visits an empty group, which leaked every rebuilt mesh's geometry.
  // Tier2: cached materials outlive rebuilds — skip them here (the
  // renderer disposes the cache once, in dispose()).
  for (const child of [...group.children]) {
    child.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) {
          material.forEach((m) => {
            if (!isCachedMaterial(m)) m.dispose();
          });
        } else if (!isCachedMaterial(material)) {
          material.dispose();
        }
      }
    });
    group.remove(child);
  }
  group.clear();
}
