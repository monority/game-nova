import { describe, expect, it } from "vitest";
import { createHover } from "@/renderer/hover.js";
import { foodHutReachCells } from "@/domain/production/gathering.js";
import { lumberCampReachCells } from "@/domain/production/extraction.js";

/**
 * The reach markers (Step167-quater) are the only thing that shows a player what
 * a hut will work. There are no pixels here, but the two mistakes that matter
 * without pixels are checkable: the pool must be big enough for the whole reach,
 * and the markers must follow the cells they are given — including clearing.
 */
describe("hover reach markers", () => {
  it("has one marker per cell a hut can walk to, and no fewer", () => {
    const hover = createHover();
    const reach = foodHutReachCells(5, 5);
    expect(reach).toHaveLength(12);
    expect(hover.reachGroup.children).toHaveLength(reach.length);
    hover.dispose();
  });

  it("shows exactly the cells it is given, then clears them", () => {
    const hover = createHover();
    const reach = foodHutReachCells(5, 5);
    hover.setReach(reach);
    const visible = () =>
      hover.reachGroup.children.filter((marker) => marker.visible);
    expect(visible()).toHaveLength(reach.length);

    hover.setReach(reach.slice(0, 3));
    expect(visible()).toHaveLength(3);

    hover.setReach(null);
    expect(visible()).toHaveLength(0);
    hover.dispose();
  });

  it("shows a lumber camp's four cells from the same pool (Step167-sexies)", () => {
    const hover = createHover();
    const reach = lumberCampReachCells(5, 5);
    hover.setReach(reach);
    const visible = hover.reachGroup.children.filter((marker) => marker.visible);
    expect(visible).toHaveLength(4);
    hover.setReach(null);
    expect(hover.reachGroup.children.filter((marker) => marker.visible)).toHaveLength(0);
    hover.dispose();
  });
});
