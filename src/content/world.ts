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
// Step167 (owner decision, 2026-12-08): "plus de bois sur la carte" — the
// smallest option of the three the plan measured, because it changes no law,
// only the offer.
//
// Measured on the village of Step167 (empty 24 × 24 board, the bench plays from
// scratch) with the Age-1 door at 20 mouths: 240 wood (two piles, the Step151
// budget) is burnt before tick 60. The village then lives on the parks'
// regrowth, cannot pay the parks that would give it air, and dies of pollution
// — populated 41 at tick 60, 1 at tick 3000, satisfaction 0 %. At 480 (four
// piles) it fills 14 houses (70 beds) and holds 100 % satisfaction from tick
// 120 to 3000 with 119 wood still in the ground; at 960 it holds the very same
// colony and keeps 3 units at the end. 480 is therefore the measured need, and
// the extra 480 buys no mouth — the forest is finite on purpose.
// Step167 (owner, 2026-12-08) : « que la carte de base contienne pas mal de
// bois + pierre et nourriture ». Six piles de 240, mesurées : avec 480 le
// village tient l'âge 2 (70 bouches à 100 %) mais n'a jamais le bois de ses
// sept parcs de confort ; avec 1 440 il franchit l'âge 3. La forêt reste
// FINIE (aucune repousse hors des parcs) : six piles sont une réserve de
// départ, pas une source infinie.
// Step167-bis (propriétaire, 2026-12-08) : « les ressources sont déjà sur la
// carte […] il faudrait les étendre de beaucoup […] c'est une carte facile ».
// Huit piles de 400 = 3 200 bois, deux fois la réserve de départ précédente.
// La forêt reste finie (aucune repousse hors des parcs), mais elle ne doit plus
// être le mur du premier quart d'heure : un village qui paie maisons, huttes,
// puits et fermes ne doit pas se figer à 27 bouches parce qu'il n'y a plus un
// arbre.
export const SHIPPED_WOOD_DEPOSITS = [
  { x: 4, y: 4, amount: 400 },
  { x: 18, y: 6, amount: 400 },
  { x: 12, y: 2, amount: 400 },
  { x: 20, y: 20, amount: 400 },
  { x: 2, y: 9, amount: 400 },
  { x: 21, y: 4, amount: 400 },
  { x: 9, y: 3, amount: 400 },
  { x: 22, y: 12, amount: 400 },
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
// Step167 (owner, 2026-12-08) : la pierre suit le bois — quatre piles de 240.
// La pierre ne repousse jamais : c'est donc la ressource qui borne une partie
// longue, et l'âge 1 n'en consomme presque rien (une maison est en bois).
export const SHIPPED_STONE_DEPOSITS = [
  { x: 7, y: 18, amount: 300 },
  { x: 17, y: 17, amount: 300 },
  { x: 4, y: 15, amount: 300 },
  { x: 20, y: 10, amount: 300 },
  { x: 14, y: 20, amount: 300 },
  { x: 1, y: 13, amount: 300 },
] as const;

/**
 * Foraging grounds (Step167-bis). The owner's ask, word for word: « ce n'est pas
 * parce qu'on place le centre de colonie que les ressources apparaissent. Les
 * ressources sont déjà sur la carte ». The land therefore carries its berries
 * from tick 0, like wood and stone — placing the Center no longer plants
 * anything, and the player may settle next to food rather than hope for it.
 *
 * Sixteen patches of 2 000 across the 24 × 24 board: a patch feeds one hut for
 * 250 ticks at 8/tick (Step167-ter) and regrows on the land's own beat, so a
 * village has room to forage without the larder being the clock. Finite on
 * purpose: the farm is still the upgrade (12/tick per hand against 8, and a
 * field never runs out).
 */
export const SHIPPED_FOOD_DEPOSITS = [
  { x: 6, y: 6, amount: 2000 },
  { x: 10, y: 6, amount: 2000 },
  { x: 14, y: 8, amount: 2000 },
  { x: 8, y: 10, amount: 2000 },
  { x: 16, y: 10, amount: 2000 },
  { x: 12, y: 12, amount: 2000 },
  { x: 6, y: 12, amount: 2000 },
  { x: 18, y: 14, amount: 2000 },
  { x: 10, y: 16, amount: 2000 },
  { x: 14, y: 16, amount: 2000 },
  { x: 12, y: 18, amount: 2000 },
  { x: 8, y: 20, amount: 2000 },
  { x: 2, y: 20, amount: 2000 },
  { x: 22, y: 8, amount: 2000 },
  { x: 2, y: 2, amount: 2000 },
  { x: 22, y: 22, amount: 2000 },
] as const;

/** The opening the game hands the player, deposits included. */
export const SHIPPED_WORLD_CONFIG: WorldConfig = {
  seed: "nova-default",
  width: 24,
  height: 24,
  woodDeposits: SHIPPED_WOOD_DEPOSITS,
  stoneDeposits: SHIPPED_STONE_DEPOSITS,
  foodDeposits: SHIPPED_FOOD_DEPOSITS,
};
