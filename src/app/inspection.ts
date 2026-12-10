/**
 * Ce qu'une cellule a à dire — le contenu de l'inspection et du survol.
 *
 * Extrait de `input.ts` le 2026-12-05 : `attachInput` faisait deux métiers à la
 * fois, DÉCRIRE une cellule et AGIR dessus. Ce module ne fait que décrire : il
 * lit l'état et n'écrit rien. Le câblage des événements, les commandes et le
 * mode route restent dans `input.ts`.
 *
 * Les deux fonctions ci-dessous sont pures et prennent l'état en argument :
 * elles se lisent, se testent et se comparent sans DOM ni écouteur.
 */
import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { cellKey } from "@/domain/shared/cells.js";
import { allRoadCells } from "@/domain/road/road.js";
import {
  buildLogisticsMap,
  logisticsDistance,
  logisticsEfficiencyPercent,
} from "@/domain/logistics/logistics.js";
import {
  pollutionContributionForBuilding,
  pollutionContributionPerTick,
  pollutionIfMothballed,
} from "@/domain/environment/environment.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { depositLine, woodLine } from "@/application/queries/forest.js";
import { residenceLevelLine } from "./details.js";
import { BUILDING_DETAIL, detailWithGroundLine, gatheringReachLine, woodReachLine } from "./ui/copy/buildings.js";
import { FOOD_HUT_REACH, foodHutReachCells } from "@/domain/production/gathering.js";
import { LUMBER_CAMP_REACH, lumberCampReachCells } from "@/domain/production/extraction.js";
import { reachSummary } from "@/application/queries/reach.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { houseChestCapacity } from "@/domain/building/heating.js";
import {
  buildingLabel,
  buildingStatusLine,
  houseChestLine,
  hoverBuildingLine,
  loadBearingClause,
  logisticsLineLine,
  pollutionAbsorbedLine,
  pollutionBuildingLine,
  pollutionEmittedLine,
  pollutionMothballedLine,
  roadHoverLine,
  roadLabelLine,
  roadStatusLine,
  stoneDepositLine,
} from "./ui/copy/inspection.js";
import type { InspectionInfo, RemoveBuildingInfo } from "@/app/ui/inspectionPanel.js";

/** Ce que le panneau doit montrer, et la phrase de statut qui l'accompagne. */
interface InspectionRead {
  info: InspectionInfo;
  status: string;
}

/** Bâtiment posé sur cette cellule, s'il y en a un. */
const buildingAt = (state: GameState, x: number, y: number): Building | undefined =>
  Object.values(state.buildings).find((b) => b.x === x && b.y === y);

/** Logistics state line for extraction worksites (states only, Step050). */
/** The grounds a hut walks to, in the player's words (Step167-quater). */
function hutGroundLine(state: GameState, building: Building): string {
  const { grounds, units } = reachSummary(
    state.foodDeposits,
    foodHutReachCells(building.x, building.y),
  );
  return gatheringReachLine(grounds, units, FOOD_HUT_REACH);
}

/** The timber a camp can still cut from where it stands (Step167-sexies). */
function campGroundLine(state: GameState, building: Building): string {
  const { grounds, units } = reachSummary(
    state.woodDeposits,
    lumberCampReachCells(building.x, building.y),
  );
  return woodReachLine(grounds, units, LUMBER_CAMP_REACH);
}

function logisticsLine(state: GameState, building: Building): string | undefined {
  if (building.type !== "lumberCamp" && building.type !== "quarry") return undefined;
  const map = buildLogisticsMap(state);
  const d = logisticsDistance(state, building, map);
  const eff = logisticsEfficiencyPercent(state, building, map);
  const where = d === Infinity ? "aucun chemin" : `${d} cases`;
  return logisticsLineLine(eff, where);
}

/**
 * Per-building pollution line (states only, Step056 F1): names the rate this
 * building adds to (or removes from) the colony stock, so the emitted/absorbed
 * totals in the stats panel become traceable. Since Step083 emission follows
 * activity, not staffing, so there is no "unstaffed emitter" case left: a
 * workshop that stands also pollutes.
 *
 * An absorbing building that the colony DEPENDS on says so, because removing it
 * looks cheaper than it is (mothballing the day-0 park saves 1/tick and shuts
 * admission 38 ticks later).
 */
function pollutionLine(state: GameState, building: Building): string | undefined {
  const rate = pollutionContributionPerTick(building.type);
  if (rate === 0) return undefined;
  if (!building.active) return pollutionMothballedLine();
  if (building.status !== "operational") return pollutionBuildingLine();
  // The shared contribution decides, so the line cannot claim an emission the
  // tick does not charge.
  const contribution = pollutionContributionForBuilding(building);
  if (contribution > 0) return pollutionEmittedLine(contribution);
  const without = pollutionIfMothballed(state, building.id);
  const loadBearing =
    without !== null && without.net > 0 && without.blocksInTicks !== null
      ? loadBearingClause(without.blocksInTicks)
      : "";
  return pollutionAbsorbedLine(-contribution, loadBearing);
}

/** Hover tooltip text for a cell (states, not instructions). */
export function describeCell(state: GameState, x: number, y: number): string | null {
  const building = buildingAt(state, x, y);
  if (building) {
    // The hover speaks the screen's language: the catalog's own name and the
    // three states in French, so the tooltip cannot stay English under a
    // French panel.
    const flags = [
      building.status === "operational" ? "opérationnel" : "en construction",
      building.staffed ? "avec ouvrier" : null,
      building.active ? null : "au repos",
    ].filter((flag): flag is string => Boolean(flag));
    return hoverBuildingLine(BUILDING_DEFINITIONS[building.type].displayName, flags);
  }
  const key = cellKey(x, y);
  // One home for the deposit reading: stock, ceiling and who tends it.
  const wood = depositLine(state, x, y);
  if (wood) return wood;
  const stone = state.stoneDeposits[key];
  if (stone && stone.remaining > 0) return stoneDepositLine(stone.remaining);
  if (allRoadCells(state.roads).has(key)) return roadHoverLine();
  return null;
}

/**
 * The inspection panel for a cell: the building's own verdict, or the road's,
 * and nothing invented. `null` means "nothing here" — the caller clears the
 * panel, and shows no status line, exactly as before the split.
 */
export function inspectionFor(state: GameState, x: number, y: number): InspectionRead | null {
  const building = buildingAt(state, x, y);
  if (building) {
    // staffing line for workplaces: rank in the fixed assignment order and its
    // state (staffed / idle / mothballed / no road / building)
    const staffing = getStaffingOverview(state).entries.find((e) => e.id === building.id);
    const levelLine =
      building.type === "residence" ? residenceLevelLine(state, building.id) : "";
    // Step167-quater: the inspector states the hut's reach, not just its idea
    // of a yield — the player could not tell a good spot from a blind one.
    const detail =
      building.type === "gatheringHut"
        ? detailWithGroundLine(BUILDING_DETAIL.gatheringHut, hutGroundLine(state, building))
        : building.type === "lumberCamp"
          ? detailWithGroundLine(BUILDING_DETAIL.lumberCamp, campGroundLine(state, building))
          : BUILDING_DETAIL[building.type];
    const info: RemoveBuildingInfo = {
      kind: "building",
      id: building.id,
      label: buildingLabel({
        id: building.id,
        type: building.type,
        status: building.status,
        active: building.active,
        levelLine,
      }),
      detail,
      active: building.active,
      staffing: staffing?.staffingLine,
      activity: staffing?.activityLine,
      logistics: logisticsLine(state, building),
      pollution: pollutionLine(state, building),
      // Step176 : une maison a un coffre ; le panneau dit ce qu'elle garde et
      // si elle est chaude. Les autres bâtiments gardent leur ligne de bois.
      wood:
        building.type === "residence"
          ? houseChestLine(building.wood, houseChestCapacity(state))
          : woodLine(state, building),
    };
    return {
      info,
      status: buildingStatusLine(building.id, building.type, building.status),
    };
  }
  const key = cellKey(x, y);
  if (allRoadCells(state.roads).has(key)) {
    return {
      info: { kind: "road", cell: key, label: roadLabelLine(key) },
      status: roadStatusLine(key),
    };
  }
  return null;
}
