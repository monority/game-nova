import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import type { BuildingType } from "@/content/buildings.js";
import { staffingDecision } from "@/domain/jobs/jobs.js";
import { staffingOrder } from "@/domain/jobs/jobs.access.js";
import {
  buildingActivity,
  type BuildingActivityReason,
} from "@/domain/building/activity.js";
import { compareCellsWithId } from "@/domain/shared/cells.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";

/**
 * Staffing visibility (Step025): a derived, read-only view of the workforce
 * assignment computed by the simulation's assignJobs phase. Presentation
 * logic only — no rule is redefined here:
 *
 * - eligible and rank come from `staffingOrder`, the simulation's own order
 *   (priority class: food, water, then everything else; y, x, id inside a class);
 * - staffed comes from `staffingAssignment`, the same greedy pass the tick's
 *   last phase runs, hydric reserve included. Both used to be re-derived here
 *   by cell order alone, which let the surface show a workshop as staffed while
 *   the simulation staffed the camp behind it (Phase 0 audit);
 * - state/reason answer "why is this workplace not staffed?" with states,
 *   never instructions (design rule §7).
 *
 * W1 finalisation: `activity`/`activityLine` answer "why is this building not
 * PRODUCING?" from the assignment decision itself (`buildingActivity`) — the
 * same verdict the tick applied, so the panel cannot invent a cause. Labels
 * are the player-facing French names of those causes.
 */

/**
 * W1: the player-facing names of the activity verdicts (owner's labels). Kept
 * beside the reason type so a new cause cannot be added without a name, and so
 * the panel never invents its own wording.
 */
const ACTIVITY_LABEL: Record<BuildingActivityReason, string> = {
  operational: "Opérationnel",
  no_workers: "Aucun travailleur disponible",
  insufficient_input: "Matière première insuffisante",
  disconnected: "Connexion logistique manquante",
  inactive: "Bâtiment au repos",
  under_construction: "En construction",
  no_tools: "Outils épuisés",
};

type StaffingState = "staffed" | "idle" | "mothballed" | "no-road" | "under-construction";

/**
 * Why a workplace is not staffed, in the ASSIGNMENT's own vocabulary: the two
 * reasons a rank can fail (no hands left in the bucket, no wood for the batch)
 * come from `staffingDecision().rejected`, the other three from the building's
 * own state. They used to be hardcoded to `no-workers`, which read a workshop
 * skipped by the wood budget as a shortage of colonists — the same post then had
 * two answers depending on the surface asked (Step096).
 */
type IdleReason =
  | "no-workers"
  | "no-input"
  | "no-road"
  | "mothballed"
  | "under-construction"
  | null;

interface StaffingEntry {
  id: string;
  type: BuildingType;
  x: number;
  y: number;
  /** 1-based rank among eligible workplaces in staffing order; null when not eligible. */
  order: number | null;
  state: StaffingState;
  reason: IdleReason;
  /** Human-readable state line for inspection (states only). */
  staffingLine: string;
  /** Why the building is not producing — the assignment's own verdict. */
  activity: BuildingActivityReason;
  /** Player-facing name of that verdict (French, owner's mission W1). */
  activityLine: string;
}

export interface StaffingOverview {
  /** Colonists available to work (population). */
  workers: number;
  /** Workplaces competing for workers (matches assignJobs eligibility). */
  eligible: number;
  staffed: number;
  /** Operational workplaces no road reaches (a fixable access defect). */
  unconnected: number;
  /** Eligible workplaces in staffing rank order first, then the rest in canonical order. */
  entries: StaffingEntry[];
}

export function getStaffingOverview(state: GameState): StaffingOverview {
  const workplaces = Object.values(state.buildings)
    .filter((b) => BUILDING_DEFINITIONS[b.type].jobCapacity > 0)
    .sort(compareCellsWithId);

  const eligible = staffingOrder(state);
  // ONE decision for the whole overview: every line comes from the same pass.
  const decision = staffingDecision(state);
  const staffedIds = decision.assigned;

  const rankById = new Map(eligible.map((b, index) => [b.id, index + 1]));
  const eligibleTotal = eligible.length;

  const entryFor = (building: Building): StaffingEntry => {
    const order = rankById.get(building.id) ?? null;
    const activity = buildingActivity(state, building, decision);
    const activityLine = ACTIVITY_LABEL[activity];
    if (order !== null) {
      if (staffedIds.has(building.id)) {
        return {
          id: building.id, type: building.type, x: building.x, y: building.y,
          order, state: "staffed", reason: null,
          staffingLine: `affectation ${order}/${eligibleTotal} · avec ouvrier`,
          activity, activityLine,
        };
      }
      return {
        id: building.id, type: building.type, x: building.x, y: building.y,
        order, state: "idle", reason: decision.rejected.get(building.id) ?? "no-workers",
        staffingLine: `affectation ${order}/${eligibleTotal} · sans ouvrier`,
        activity, activityLine,
      };
    }
    if (building.status === "underConstruction") {
      return ineligible(building, "under-construction", "under-construction", "affectation · en construction", activity, activityLine);
    }
    if (!building.active) {
      return ineligible(building, "mothballed", "mothballed", "affectation · au repos", activity, activityLine);
    }
    return ineligible(building, "no-road", "no-road", "affectation · sans accès routier", activity, activityLine);
  };

  const entries = workplaces.map(entryFor);

  const ranked = entries
    .filter((e): e is StaffingEntry & { order: number } => e.order !== null)
    .sort((a, b) => a.order - b.order);
  const unranked = entries.filter((e) => e.order === null).sort(compareCellsWithId);

  return {
    workers: state.population,
    eligible: eligible.length,
    staffed: staffedIds.size,
    unconnected: entries.filter((e) => e.reason === "no-road").length,
    entries: [...ranked, ...unranked],
  };
}

function ineligible(
  building: Building,
  state: StaffingState,
  reason: IdleReason,
  staffingLine: string,
  activity: BuildingActivityReason,
  activityLine: string,
): StaffingEntry {
  return {
    id: building.id, type: building.type, x: building.x, y: building.y,
    order: null, state, reason, staffingLine, activity, activityLine,
  };
}
