/**
 * Food conservation (Step067): the granary loses a fixed share of its stock
 * every tick. A content value, not a simulation literal — the phase reads it
 * from here so a rate change has exactly one home
 * (docs/roadmap/Step056-food-preservation-design.md §8).
 *
 * This is a STORAGE-LOSS RATE, not a shelf life: it degrades the aggregate
 * stock (fresh production included), never the age of individual units. No
 * FIFO, no cohorts — do not present it as an expiry system.
 *
 * 3% is the first rate measured to stop the granary pinning at +3/tick
 * (Step056 §7); it remains an experimental value to be re-measured, not a
 * settled balance constant.
 */
// Step167-bis (propriétaire, 2026-12-08) : « les ressources descendent
// beaucoup trop vite, c'est un jeu de gestion, donc c'est assez lent ». À 3 %
// par tick, un grenier de 180 perdait 5,4 unités par tick — plus que les cinq
// colons qui le mangeaient — et tout stock un peu gros fondait en une minute,
// sans que le joueur puisse rien y lire. 0,2 %/tick garde la conservation
// visible sans jamais être la première cause d'une famine au démarrage.
export const FOOD_SPOILAGE_RATE_PER_TICK = 0.002;

/**
 * Step152 (owner 2026-12-04): « les fruits se détériorent plus vite à cause du
 * temps ». In the lean season the WEATHER takes its share of the harvest, not
 * the soil: the same granary loses this much more per tick, gathered food first
 * because that is what a stone-age band lives on. Added to the base rate, so
 * winter rots 5%/tick against 3% in the growing seasons.
 *
 * Deliberately a surcharge on the ONE conservation law rather than a separate
 * per-source rate: the granary holds one stock (`state.resources.food`), and a
 * second rate for "gathered" food would need cohorts the model does not have
 * (docs/roadmap/Step056-food-preservation-design.md §8).
 *
 * Kept at 2 points after measuring 1 (2026-12-05). The owner's constraint was
 * that winter must not be too punitive, so the surcharge was tried at 1 — and
 * the self-play line stalled at pop 18 instead of 20: a milder winter let the
 * colony grow past its wells, and the water crisis cost it the same two people
 * the granary had spared. The season's cost is also not the reason it felt
 * punitive: the tick always charged these 2 points, while every forecast quoted
 * the 3% base. Step153 fixes the QUOTE (one law, read by the tick, the reserve
 * doctrine, the season outlook and the alert) rather than adding or removing
 * the cost — winter is not harder than before, it is only no longer hidden.
 */
export const LEAN_SEASON_SPOILAGE_SURCHARGE = 0.002;
