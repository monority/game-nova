import { describe, expect, it } from "vitest";
import { reachSummary } from "@/application/queries/reach.js";
import { cellKey } from "@/domain/shared/cells.js";

/**
 * Step168 — one reading of "what can this post still take". The four copies it
 * replaces (hut and camp, pointer and inspector) all counted the same way; the
 * cases below are the ones that made them differ in practice: an empty cell, a
 * cell with no deposit at all, and a reach that holds several grounds.
 */
describe("reachSummary", () => {
  const cells = [
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 1, y: 2 },
  ];

  it("counts nothing when the reach holds no deposit", () => {
    expect(reachSummary({}, cells)).toEqual({ grounds: 0, units: 0 });
  });

  it("skips an exhausted cell and a cell with no entry", () => {
    const deposits = {
      [cellKey(1, 1)]: { remaining: 0 },
      [cellKey(2, 1)]: { remaining: 7 },
    };
    expect(reachSummary(deposits, cells)).toEqual({ grounds: 1, units: 7 });
  });

  it("sums every ground in reach", () => {
    const deposits = {
      [cellKey(1, 1)]: { remaining: 4 },
      [cellKey(2, 1)]: { remaining: 6 },
      [cellKey(1, 2)]: { remaining: 2 },
    };
    expect(reachSummary(deposits, cells)).toEqual({ grounds: 3, units: 12 });
  });

  it("reads only the cells it is given, never a wider reach", () => {
    const deposits = {
      [cellKey(1, 1)]: { remaining: 4 },
      [cellKey(9, 9)]: { remaining: 100 },
    };
    expect(reachSummary(deposits, [{ x: 1, y: 1 }])).toEqual({ grounds: 1, units: 4 });
  });
});
