import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * One mesh for a whole material's worth of cells (Step168).
 *
 * The scene used to issue one draw call per cell — 609 of the opening's 639
 * were the static floor alone. Builders place a clone per cell, then hand the
 * list here: the clones are merged and disposed, and the group gains a single
 * mesh. A material with no cells adds nothing, so an empty group stays empty.
 */
export function addMerged(
  group: THREE.Group,
  geometries: THREE.BufferGeometry[],
  material: THREE.Material,
): void {
  if (geometries.length === 0) return;
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return;
  group.add(new THREE.Mesh(merged, material));
}
