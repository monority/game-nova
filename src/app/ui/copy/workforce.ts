import type { ColonyStats } from "@/application/queries/stats.js";

/**
 * Step146 §7 D-F: the workforce sentences, the one copy both the cockpit and
 * the player screen read. They lived in `statsPanel.ts` and `playerPanel.ts`
 * imported them from it — the only panel-to-panel import of `src/app/ui/`;
 * moving the sentences here removes the coupling without moving a rule.
 */

/**
 * Step143 R1: the workforce row, from the query's three terms. "22 / 26
 * occupés" reads the same whether the colony is short of posts or holds four
 * hands nobody employs; the spare count tells the two apart, and is shown
 * only while there is one (Step119's rule: every colonist with a post, and
 * this row pays nothing for the fact).
 */
export function workforceLine(stats: ColonyStats): string {
  const ratio = `${stats.staffedWorkplaces} / ${stats.eligibleWorkplaces} occupés`;
  return stats.spareWorkers > 0 ? `${ratio} · ${stats.spareWorkers} sans poste` : ratio;
}

/**
 * Step143 R1: the idle row names every vacant post AND its cause. The cause
 * is left out only for `no_workers`, the one cause the line always meant: the
 * value column is ~156 px (Step075), and on the reference line every post is
 * short of hands, so a tag on each group would wrap the row it cannot afford
 * to wrap. Every other cause is named, and a line without a tag therefore
 * never hides one — the hover states the full split.
 */
export function idleLine(stats: ColonyStats): string {
  return stats.idleWorkplaces
    .map((idle) => {
      if (idle.causes.length === 1) {
        const [only] = idle.causes;
        return `${idle.count} ${idle.name}${only && only.reason !== "no_workers" ? ` (${only.label})` : ""}`;
      }
      // One kind, several causes: no default to lean on, so all are named.
      const split = idle.causes.map((cause) => `${cause.count} ${cause.label}`).join(", ");
      return `${idle.count} ${idle.name} (${split})`;
    })
    .join(" · ");
}

/** Exhaustive split for the row's hover, the row itself staying short. */
export function idleDetail(stats: ColonyStats): string {
  if (stats.idleWorkplaces.length === 0) return "";
  const split = stats.idleWorkplaces
    .map(
      (idle) =>
        `${idle.count} ${idle.name} (${idle.causes
          .map((cause) => `${cause.count} ${cause.label}`)
          .join(", ")})`,
    )
    .join(" · ");
  return `Postes laissés vides par l'affectation, avec leur cause. Un type sans cause manque de mains : ${split}`;
}
