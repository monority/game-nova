import type * as THREE from "three";

/**
 * Profiling counters (Step027, out of `renderer.ts` by Step163): render cost
 * and allocation steady-state. `update()` rebuilds meshes per tick; these
 * numbers are what the performance spec reads.
 */
export interface PerfStats {
  drawCalls: number;
  geometries: number;
  textures: number;
  programs: number;
  triangles: number;
  /** update() invocations since boot. */
  updateCount: number;
  /** Wall time of the most recent update() (mesh rebuild). */
  lastUpdateMs: number;
  /** Mean update() wall time across all invocations. */
  avgUpdateMs: number;
}

export function createPerfCounters(): {
  record(elapsedMs: number): void;
  stats(info: THREE.WebGLInfo): PerfStats;
} {
  let updateCount = 0;
  let updateMsTotal = 0;
  let lastUpdateMs = 0;

  return {
    record(elapsedMs: number): void {
      lastUpdateMs = elapsedMs;
      updateCount += 1;
      updateMsTotal += elapsedMs;
    },
    stats(info: THREE.WebGLInfo): PerfStats {
      return {
        drawCalls: info.render.calls,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs?.length ?? 0,
        triangles: info.render.triangles,
        updateCount,
        lastUpdateMs,
        avgUpdateMs: updateCount > 0 ? updateMsTotal / updateCount : 0,
      };
    },
  };
}
