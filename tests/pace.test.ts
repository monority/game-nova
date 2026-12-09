import { describe, expect, it } from "vitest";
import { BASE_TICK_MS, tickIntervalMs } from "@/app/loop.js";
import { SPEED_SETTINGS } from "@/app/ui/kit.js";
import { SEASONS, SEASON_LENGTH_TICKS } from "@/content/seasons.js";

/**
 * The pace guard (Step167-quater, owner: « les saisons vont beaucoup trop vite,
 * c'est un city builder, c'est censé être lent »).
 *
 * The clock is a law like any other and it drifted silently once: at 2 ticks/s
 * with 15-tick seasons a YEAR went by in 30 seconds, and nobody had written the
 * number down. These assertions exist so the next tuning of the tick, the speeds
 * or the season length has to say, in seconds, what a year costs the player.
 */

const YEAR_TICKS = SEASON_LENGTH_TICKS * SEASONS.length;

/** Real seconds a run of ticks takes at an absolute rate. */
function seconds(ticks: number, ticksPerSecond: number): number {
  return (ticks * tickIntervalMs(ticksPerSecond)) / 1000;
}

describe("pace of the game", () => {
  it("a year lasts two minutes at 1× — long enough to plan a winter", () => {
    expect(YEAR_TICKS).toBe(120);
    expect(BASE_TICK_MS).toBe(1000);
    expect(seconds(YEAR_TICKS, 1)).toBe(120);
    // one season = 30 s at 1×; the lean one is the beat the player plans for
    expect(seconds(SEASON_LENGTH_TICKS, 1)).toBe(30);
    expect(SEASONS.filter((season) => season.lean)).toHaveLength(1);
  });

  it("1× is a real crawl and 8× is exactly eight ticks a second", () => {
    const paused = SPEED_SETTINGS.find((setting) => setting.id === "pause");
    const running = SPEED_SETTINGS.filter((setting) => setting.ticksPerSecond > 0);
    expect(paused?.ticksPerSecond).toBe(0);
    expect(running[0]).toMatchObject({ id: "1x", ticksPerSecond: 1 });
    expect(running.at(-1)).toMatchObject({ id: "8x", ticksPerSecond: 8 });
    // a year still takes 15 s at the fastest speed: fast-forward, not teleport
    expect(seconds(YEAR_TICKS, 8)).toBe(15);
  });
});
