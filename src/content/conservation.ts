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
export const FOOD_SPOILAGE_RATE_PER_TICK = 0.03;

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
 */
export const LEAN_SEASON_SPOILAGE_SURCHARGE = 0.02;
