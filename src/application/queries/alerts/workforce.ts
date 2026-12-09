import type { GameState } from "@/domain/simulation/state.js";
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { getStaffingOverview, type StaffingOverview } from "../staffing.js";
import { ticksUntilDiscontentDeparture } from "@/domain/population/satisfaction.js";
import type { Alert } from "./types.js";

/**
 * Workforce (Step025, reworked Step057 F5, reopened Step156): two fixable
 * defects, one line each.
 *
 * - An operational post that the assignment left without a hand. Step057 F5
 *   kept this out of the stream as permanent noise on a colony with more posts
 *   than colonists; Step156 reopens it because the stream now states the CAUSE
 *   and the two measured levers, which is what the age-1 camp trap lacked. The
 *   line is `info`: the vacancy is a fact about output, not an emergency, so
 *   the cockpit verdict and the healthy-colony reading stay untouched.
 * - A workplace no road reaches (Step025, `info` as well).
 *
 * Step167 P3 adds the mood: a village under the discontent threshold says so,
 * with the countdown the simulation itself holds (`mecontentementTicks`), so the
 * departure is announced before it happens — the owner's rule is "il reste,
 * mais si la satisfaction est trop basse POUR UN MOMENT, il s'en va".
 *
 * Idle for missing input or because the player mothballed the post stays out:
 * the first is the wood budget's verdict, the second the player's own act, and
 * both are named per building in the inspection. A colony with no inhabitants
 * has no workforce to report at all.
 */
export function workforceAlerts(
  state: GameState,
  staffing?: StaffingOverview,
): Alert[] {
  const overview = staffing ?? getStaffingOverview(state);
  const alerts: Alert[] = [];

  // The posts the assignment rejected for want of HANDS, grouped by kind so a
  // row of five huts reads once. The catalog owns both the singular name and
  // its plural (Step157): a count above 1 cannot reuse "1 Workshop".
  const vacant = new Map<BuildingType, number>();
  for (const entry of overview.entries) {
    if (entry.state !== "idle" || entry.reason !== "no-workers") continue;
    vacant.set(entry.type, (vacant.get(entry.type) ?? 0) + 1);
  }
  if (state.population > 0 && vacant.size > 0) {
    const names = [...vacant]
      .map(([type, count]) => {
        const definition = BUILDING_DEFINITIONS[type];
        return {
          // Sort on the catalog's singular name, as before: the plural is
          // display only and must not reshuffle ties.
          name: definition.displayName,
          label: count === 1 ? definition.displayName : definition.displayNamePlural,
          count,
        };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .map(({ label, count }) => `${count} ${label}`)
      .join(" · ");
    // The hands short are exactly the posts rejected for want of hands — an
    // idle post waiting for wood is another line's business and must not
    // inflate this count.
    const short = [...vacant.values()].reduce((sum, count) => sum + count, 0);
    const hands = short === 1 ? "1 main manquante" : `${short} mains manquantes`;
    alerts.push({
      severity: "info",
      message: `Postes : ${names} sans ouvrier — ${hands} (une maison en ajoute une ; un poste occupé mis au repos en libère une)`,
    });
  }

  if (overview.unconnected > 0) {
    alerts.push({
      severity: "info",
      message: `Postes : ${overview.unconnected} sans accès routier`,
    });
  }
  return alerts;
}

/**
 * The mood line (Step167 P3): the village states its percentage and how long it
 * has left before somebody leaves. A `warning`, because a departure is a loss
 * the player can still prevent — the owner's rule is a delay, not a verdict.
 *
 * Silent unless a departure is actually queued: `ticksUntilDiscontentDeparture`
 * returns null above the threshold, so a content village never pays a line.
 */
export function discontentAlert(state: GameState): Alert | null {
  const ticks = ticksUntilDiscontentDeparture(state);
  if (ticks === null || state.population === 0) return null;
  const tail =
    ticks === 0
      ? "un habitant part maintenant"
      : `un habitant partira dans ${ticks} ticks`;
  return {
    severity: "warning",
    message: `Village mécontent (${state.satisfaction} %) · ${tail}`,
  };
}
