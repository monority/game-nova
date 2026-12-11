import type { GameState } from "@/domain/simulation/state.js";
import type { TickFlows } from "@/domain/simulation/tick.js";
import type { StaffingOverview } from "./staffing.js";
import type { ColonyStats } from "./stats/types.js";
import {
  readBills,
  readEnvironment,
  readInputs,
  readMoney,
  readPeople,
  readSurvival,
} from "./stats/readers.js";

/**
 * Derived read-only view for the UI (queries never mutate state).
 *
 * Step168: the ledger's shape lives in `stats/types.ts` and its five sections
 * in `stats/readers.ts`; this file only assembles them over one `readInputs`
 * pass, so a surface can read the ledger without walking the harvest.
 */

export type { ColonyStats } from "./stats/types.js";

/**
 * `flows` are the measurements of the last tick (Step067). Optional: without
 * them the per-tick losses read 0 rather than being invented — the canonical
 * stocks are unaffected either way.
 */
/**
 * Step096: `staffing` lets one tick's assignment serve every surface that
 * needs it. The overview was computed once here and once inside `getAlerts`
 * for the same tick (measured 0.12 ms twice, on ~0.7 ms of reads); the
 * parameter keeps a single verdict per tick without caching anything, so a
 * command that changes the colony can never read a stale one.
 *
 * Step162: the body is now five sections over one `readInputs` pass, so a
 * surface can read the ledger without walking the harvest.
 */
export function getColonyStats(
  state: GameState,
  flows?: TickFlows,
  staffing?: StaffingOverview,
): ColonyStats {
  const inputs = readInputs(state, staffing);
  return {
    tick: state.tick,
    age: state.age,
    resources: { ...state.resources },
    ...readPeople(state, inputs),
    ...readSurvival(state, flows, inputs),
    ...readBills(state, inputs),
    ...readEnvironment(state, inputs),
    ...readMoney(state, inputs),
  };
}