import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASE_TICK_MS,
  startFixedTimestepLoop,
  tickIntervalMs,
} from "@/app/loop.js";

/**
 * The fixed-timestep loop must never die silently: a throwing tick
 * stops the loop deliberately and reports through onError (the app
 * pauses and tells the player), instead of just never rescheduling.
 */

const frames: FrameRequestCallback[] = [];
vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback): number => {
  frames.push(cb);
  return frames.length;
});
vi.stubGlobal("cancelAnimationFrame", (_id: number): void => {});

afterEach(() => {
  frames.length = 0;
});

function runNextFrame(t: number): void {
  const cb = frames.shift();
  if (!cb) throw new Error("no frame scheduled");
  cb(t);
}

/**
 * Drive the loop with exact single-tick steps. NOTE: t0 is read before
 * start() captures `last`, so frame deltas must clear the step by a
 * margin that also absorbs the carry: with step 1000 and 1100 deltas,
 * every frame ticks exactly once (safe for the frame counts used here).
 */
function stepOnce(t0: number, n: number): void {
  runNextFrame(t0 + 1100 * n);
}

describe("speed law", () => {
  it("pins the documented pace: 500 ms at 1×, 62.5 ms at 8×", () => {
    // SPEED_SETTINGS is an absolute rate (2 ticks/s at 1×, 16 at 8×);
    // dividing the 1× interval instead ran every speed twice as fast.
    expect(tickIntervalMs(2)).toBe(BASE_TICK_MS);
    expect(tickIntervalMs(4)).toBe(250);
    expect(tickIntervalMs(8)).toBe(125);
    expect(tickIntervalMs(16)).toBe(62.5);
    expect(tickIntervalMs(0)).toBe(Infinity);
  });
});

describe("fixed-timestep loop error guard", () => {
  it("stops and reports instead of dying silently when a tick throws", () => {
    const bomb = new Error("boom");
    let ticks = 0;
    const errors: unknown[] = [];
    const t0 = performance.now();
    startFixedTimestepLoop(
      () => {
        ticks += 1;
        if (ticks === 2) throw bomb;
      },
      () => 1000,
      (error) => {
        errors.push(error);
      },
    );
    stepOnce(t0, 1); // tick 1 ok, reschedules
    expect(frames.length).toBe(1);
    expect(errors).toEqual([]);
    stepOnce(t0, 2); // tick 2 throws: no reschedule, error reported
    expect(ticks).toBe(2);
    expect(errors).toEqual([bomb]);
    expect(frames.length).toBe(0); // loop stopped: nothing left to run
  });

});
