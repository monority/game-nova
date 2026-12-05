import type { WorldConfig } from "@/domain/world/world.js";

/**
 * The board the shipped game boots (src/app/boot.ts) — and therefore the board
 * every bench that claims to measure the shipped game must play.
 *
 * Single source since the A4 finding of the 2026-11-27 audit: the agent bench
 * (tools/agent/play.ts) carried its own copy and had drifted to one 50-unit
 * stone pile, while the game shipped three 240-unit piles. Measurement tools
 * that re-declare the opening stop measuring the game.
 *
 * This is presentation-of-content data, not a rule: no simulation code reads
 * it, and a scenario that deliberately wants another board still overrides it
 * (`init` with explicit deposits, or `SELFPLAY_CONFIG` in tests/).
 */
export const SHIPPED_WOOD_DEPOSITS = [
  { x: 4, y: 4, amount: 120 },
  { x: 18, y: 6, amount: 120 },
] as const;

// Stone became a growth material in Step104 (house upgrades cost 4 then 6),
// so the shipped map must be able to pay for a colony, not a dozen houses.
// Measured need for housing 60 at three per house: 20 × (4 + 6) = 200 stone,
// plus 8 per warehouse. One 50-unit pile supported twelve upgrades and then
// nothing forever; three 120-unit deposits leave room to build, store and
// upgrade, while still being finite.
//
// Step112 (owner decision 2026-11-26: "les pierres en début de partie doivent
// être conséquentes"): the piles double to 240 each. The Step111 bench put a
// number on the wall — the top rung of the ladder is never reached at 360
// stone (0 of 18 runs, blocked by `insufficientStone` on 2 270 of 2 387
// ticks) and is reached at 600 (36 beds for a goal of 18). 720 is that
// measured need plus the margin a colony spends on storage (8 stone per
// warehouse), and the deposits stay finite on purpose.
export const SHIPPED_STONE_DEPOSITS = [
  { x: 7, y: 18, amount: 240 },
  { x: 17, y: 17, amount: 240 },
  { x: 4, y: 15, amount: 240 },
] as const;

/** The opening the game hands the player, deposits included. */
export const SHIPPED_WORLD_CONFIG: WorldConfig = {
  seed: "nova-default",
  width: 24,
  height: 24,
  woodDeposits: SHIPPED_WOOD_DEPOSITS,
  stoneDeposits: SHIPPED_STONE_DEPOSITS,
};
