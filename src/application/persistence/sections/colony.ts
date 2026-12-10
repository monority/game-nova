import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { RESIDENCE_STARTING_LEVEL, maxResidenceLevel } from "@/content/residence.js";
import { HOUSE_CHEST_WOOD_BY_AGE } from "@/content/heating.js";
import { cellKey, parseCellKey } from "@/domain/shared/cells.js";
import type { Building, BuildingStatus } from "@/domain/building/building.js";
import type { Road } from "@/domain/road/road.js";
import { inBounds, isBlocked } from "@/domain/world/world.js";
import { SaveValidationError } from "../save-format.js";
import {
  expectBoolean,
  expectCellKeyArray,
  expectNonNegativeInt,
  expectPositiveInt,
  expectString,
  isRecord,
} from "../save-guards.js";
import type { DepositTables, WorldParts } from "./world.js";

/**
 * La grille d'une sauvegarde (Step168) : les bâtiments et les routes, lus
 * après le monde et avant les compteurs. Aucun comportement n'a changé — les
 * messages, leur ordre et les valeurs par défaut sont ceux d'avant la découpe.
 */

/**
 * Le niveau d'une maison (v24, Step104). Absent avant v24, où chaque maison
 * était de niveau 1 — exactement ce que dit le défaut, donc la lecture conserve
 * la valeur. Le champ n'a pas de sens sur un autre type, et une sauvegarde qui
 * le prétend est une donnée corrompue, pas une maison à deux vies.
 */
function readBuildingLevel(
  raw: Record<string, unknown>,
  id: string,
  type: BuildingType,
): number {
  const level =
    raw.level === undefined
      ? RESIDENCE_STARTING_LEVEL
      : expectPositiveInt(raw.level, "building.level");
  if (type !== "residence" && level !== RESIDENCE_STARTING_LEVEL) {
    throw new SaveValidationError(`building ${id} is a ${type} with level ${level}`);
  }
  if (level > maxResidenceLevel()) {
    throw new SaveValidationError(`building ${id} has an unknown residence level: ${level}`);
  }
  return level;
}

/**
 * Le bois du coffre (v28, Step176). Absent avant v28, où aucune maison n'en
 * avait : la valeur lue est alors zéro, exactement ce qu'une maison froide
 * vaut. Un autre type n'a pas de foyer, et un coffre au-delà du plus grand
 * palier d'âge est une donnée corrompue, pas une réserve.
 */
function readBuildingWood(raw: Record<string, unknown>, id: string, type: BuildingType): number {
  const wood =
    raw.wood === undefined ? 0 : expectNonNegativeInt(raw.wood, "building.wood");
  if (type !== "residence" && wood !== 0) {
    throw new SaveValidationError(`building ${id} is a ${type} with wood in its chest`);
  }
  const ceiling = Math.max(...HOUSE_CHEST_WOOD_BY_AGE);
  if (wood > ceiling) {
    throw new SaveValidationError(`building ${id} has more wood than any chest holds: ${wood}`);
  }
  return wood;
}

/** Un bâtiment, lu et vérifié contre la carte. */
function readBuilding(raw: unknown, bounds: { width: number; height: number }): Building {
  if (!isRecord(raw)) throw new SaveValidationError("building must be an object");
  const id = expectString(raw.id, "building.id");
  const type = expectString(raw.type, "building.type") as BuildingType;
  if (!BUILDING_DEFINITIONS[type]) {
    throw new SaveValidationError(`unknown building type: ${type}`);
  }
  const status = expectString(raw.status, "building.status") as BuildingStatus;
  if (status !== "underConstruction" && status !== "operational") {
    throw new SaveValidationError(`invalid building status: ${status}`);
  }
  const x = expectNonNegativeInt(raw.x, "building.x");
  const y = expectNonNegativeInt(raw.y, "building.y");
  if (!inBounds(x, y, bounds)) {
    throw new SaveValidationError(`building ${id} is out of bounds: ${x},${y}`);
  }
  const constructionTicksLeft = expectNonNegativeInt(
    raw.constructionTicksLeft,
    "building.constructionTicksLeft",
  );
  if (status === "operational" && constructionTicksLeft !== 0) {
    throw new SaveValidationError(`operational building ${id} has construction time left`);
  }
  if (status === "underConstruction" && constructionTicksLeft === 0) {
    throw new SaveValidationError(`building ${id} is under construction with no time left`);
  }
  return {
    id,
    type,
    x,
    y,
    status,
    constructionTicksLeft,
    staffed: expectBoolean(raw.staffed, "building.staffed"),
    active: expectBoolean(raw.active, "building.active"),
    level: readBuildingLevel(raw, id, type),
    wood: readBuildingWood(raw, id, type),
  };
}

/**
 * La grille bâtie : deux bâtiments ne partagent pas une cellule, et aucun
 * n'écrase le terrain ni un gisement fini.
 */
function collectBuildingCells(
  buildings: Record<string, Building>,
  generated: WorldParts["generated"],
  deposits: DepositTables,
): Set<string> {
  const buildingCells = new Set<string>();
  for (const building of Object.values(buildings)) {
    const key = cellKey(building.x, building.y);
    if (buildingCells.has(key)) {
      throw new SaveValidationError(`two buildings occupy the same cell: ${key}`);
    }
    buildingCells.add(key);
    if (isBlocked(generated, building.x, building.y)) {
      throw new SaveValidationError(`building ${building.id} sits on a blocked cell: ${key}`);
    }
    if (deposits.woodDeposits[key] || deposits.stoneDeposits[key] || deposits.foodDeposits[key]) {
      throw new SaveValidationError(`building ${building.id} sits on a deposit: ${key}`);
    }
  }
  return buildingCells;
}

export function readBuildings(
  doc: Record<string, unknown>,
  bounds: { width: number; height: number },
  generated: WorldParts["generated"],
  deposits: DepositTables,
): { buildings: Record<string, Building>; buildingCells: Set<string> } {
  if (!Array.isArray(doc.buildings)) {
    throw new SaveValidationError("save.buildings must be an array");
  }
  const buildings: Record<string, Building> = {};
  for (const raw of doc.buildings) {
    const building = readBuilding(raw, bounds);
    if (buildings[building.id]) {
      throw new SaveValidationError(`duplicate building id: ${building.id}`);
    }
    buildings[building.id] = building;
  }
  // The anchor is AT MOST one per colony, not at least one (Step167): a village
  // saved before the player placed its Center is a legal save, and every reader
  // of the anchor already tolerates its absence (the tick produces nothing).
  // Requiring it here would have thrown the player's empty village away.
  return { buildings, buildingCells: collectBuildingCells(buildings, generated, deposits) };
}

/** Les routes, vérifiées contre la carte ET contre la grille bâtie. */
export function readRoads(
  doc: Record<string, unknown>,
  bounds: { width: number; height: number },
  generated: WorldParts["generated"],
  buildingCells: Set<string>,
): Record<string, Road> {
  if (!Array.isArray(doc.roads)) throw new SaveValidationError("save.roads must be an array");
  const roads: Record<string, Road> = {};
  const roadCells = new Set<string>();
  for (const raw of doc.roads) {
    if (!isRecord(raw)) throw new SaveValidationError("road must be an object");
    const id = expectString(raw.id, "road.id");
    if (roads[id]) throw new SaveValidationError(`duplicate road id: ${id}`);
    const cells = expectCellKeyArray(raw.cells, "road.cells");
    if (cells.length === 0) throw new SaveValidationError(`road ${id} has no cells`);
    for (const key of cells) {
      const { x, y } = parseCellKey(key);
      if (!inBounds(x, y, bounds)) {
        throw new SaveValidationError(`road ${id} cell is out of bounds: ${key}`);
      }
      if (isBlocked(generated, x, y)) {
        throw new SaveValidationError(`road ${id} crosses a blocked cell: ${key}`);
      }
      if (buildingCells.has(key)) {
        throw new SaveValidationError(`road ${id} overlaps a building at ${key}`);
      }
      if (roadCells.has(key)) throw new SaveValidationError(`duplicate road cell: ${key}`);
      roadCells.add(key);
    }
    roads[id] = { id, cells };
  }
  return roads;
}

/** Les compteurs de la colonie : combien d'êtres, de ticks, de bâtiments, de routes. */
