import type { GameState } from "@/domain/simulation/state.js";
import { getStaffingOverview, type StaffingOverview } from "../staffing.js";
import type { Alert } from "./types.js";

/**
 * Workforce access (Step025, reworked Step057 F5): the staffed/eligible ratio
 * is a permanent stat row now — information without a permanent alert on every
 * tick of a structural shortage (more workplaces than colonists is normal in
 * the D2 opening). The alert stream only carries a fixable defect: an
 * operational workplace that no road reaches. Idle by workforce alone has no
 * state-only remedy and stays out of the alerts (per-building staffing rank
 * remains inspectable).
 */
export function workforceAlert(
  state: GameState,
  staffing?: StaffingOverview,
): Alert | null {
  const unconnected = (staffing ?? getStaffingOverview(state)).unconnected;
  if (unconnected === 0) return null;
  return {
    severity: "info",
    message: `Workplaces: ${unconnected} without road access`,
  };
}
