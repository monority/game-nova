import type { ColonyStats } from "@/application/queries/stats.js";

/**
 * Season row copy (Step152). Player prose lives in `ui/copy/` — the copy ratchet
 * in `tests/structure.test.ts` counts sentences everywhere else and only goes
 * down, and the stats panel has no room left for either prose or lines (its
 * ceiling is 429). The panel keeps the row and its colour; this keeps the words.
 *
 * The harvest names whichever food posts the colony actually has: a stone-age
 * colony runs on gathering huts, and a line that said "0 fermes" over five
 * working huts read as a dead harvest.
 */

/** `Printemps · 3 ticks restants` */
export function seasonCopy(stats: ColonyStats): string {
  return `${stats.seasonLabel} · ${stats.seasonTicksLeft} ticks restants`;
}

/**
 * The lean-season sub-row: what the coming winter will cost, then the posts that
 * will be working — farms, huts, or both, never an empty tail.
 *
 * Step173 : le feu des maisons s'ajoute en queue, et seulement quand il
 * demande quelque chose. C'est la ligne que le joueur lit avant l'hiver — le
 * bois n'est plus une pile morte, c'est une dépense annoncée.
 */
export function leanSeasonCopy(stats: ColonyStats): string {
  const posts = [
    stats.workingFarms > 0 ? `${stats.workingFarms} fermes` : "",
    stats.workingGatheringHuts > 0 ? `${stats.workingGatheringHuts} huttes` : "",
  ].filter((part) => part !== "");
  const fire =
    stats.heatingWoodPerTick > 0 ? `feu ${stats.heatingWoodPerTick} bois/tick` : "";
  const tail = [...posts, fire].filter((part) => part !== "");
  const harvest = tail.length > 0 ? ` · ${tail.join(" · ")}` : "";
  return stats.seasonLean
    ? `${stats.leanSeasonShortfall} nourriture${harvest}`
    : `dans ${stats.leanSeasonTicksAway} ticks · ${stats.leanSeasonShortfall} nourriture${harvest}`;
}
