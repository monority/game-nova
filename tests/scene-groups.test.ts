import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { GameState } from "@/domain/simulation/state.js";
import { rebuildGroup } from "@/renderer/scene/groups.js";

/** A stand-in scene builder: `count` meshes, one child each. */
function builtMeshes(count: number): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  }
  return group;
}

describe("rebuildGroup", () => {
  const state = {} as GameState;

  it("moves every rebuilt child into the live group, not half of them", () => {
    const group = new THREE.Group();
    // `add` detaches the child from the group it came from, so walking the
    // live child list stopped after every other one — measured on the board:
    // 3 of 6 placed residences were drawn.
    rebuildGroup(group, state, () => builtMeshes(6));
    expect(group.children).toHaveLength(6);
  });

  it("replaces the previous build instead of stacking on it", () => {
    const group = new THREE.Group();
    rebuildGroup(group, state, () => builtMeshes(3));
    rebuildGroup(group, state, () => builtMeshes(2));
    expect(group.children).toHaveLength(2);
  });
});
