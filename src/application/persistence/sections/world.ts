import { createWorld, inBounds } from "@/domain/world/world.js";
import { normalizeDeposits, type DepositSeed, type Deposits } from "@/domain/world/deposits.js";
import { parseCellKey } from "@/domain/shared/cells.js";
import type { WorldConfig } from "@/domain/world/world.js";
import type { ResourceStock } from "@/domain/resource/resource.js";
import {
  MAX_SAVE_CELLS,
  SaveValidationError,
} from "../save-format.js";
import {
  expectCellKeyArray,
  expectDepositSeeds,
  expectDeposits,
  expectNonNegativeNumber,
  expectPositiveInt,
  expectString,
  isRecord,
} from "../save-guards.js";

/**
 * Le monde d'une sauvegarde (Step168, découpé en trois lecteurs) : le terrain
 * est REGÉNÉRÉ depuis sa configuration (ADR-005), donc la config et chaque
 * cellule de gisement doivent être cohérentes avant qu'un champ de colonie ne
 * soit lu. Messages, ordre et valeurs par défaut : ceux d'avant la découpe.
 */

/** Le monde regénéré et ses gisements, lus AVANT tout champ de colonie. */
export interface WorldParts {
  config: WorldConfig;
  generated: ReturnType<typeof createWorld>;
  woodDeposits: Deposits;
  stoneDeposits: Deposits;
  foodDeposits: Deposits;
}

/** Les trois tables de gisements, pour les contrôles de cellule. */
export type DepositTables = Pick<WorldParts, "woodDeposits" | "stoneDeposits" | "foodDeposits">;

/** La configuration du monde, et les bornes qu'elle autorise. */
function readWorldConfig(world: Record<string, unknown>): WorldConfig {
  const width = expectPositiveInt(world.width, "world.width");
  const height = expectPositiveInt(world.height, "world.height");
  if (width * height > MAX_SAVE_CELLS) {
    throw new SaveValidationError(
      `world is too large: ${width}×${height} exceeds ${MAX_SAVE_CELLS} cells`,
    );
  }
  const blockedCells = expectCellKeyArray(world.blockedCells, "world.blockedCells");
  if (blockedCells.length > width * height) {
    throw new SaveValidationError(
      `world.blockedCells holds ${blockedCells.length} entries, more than the ${width * height} cells the world has`,
    );
  }
  const woodSeeds = expectDepositSeeds(world.woodDeposits, "world.woodDeposits");
  const stoneSeeds = expectDepositSeeds(world.stoneDeposits, "world.stoneDeposits");
  // Step152: absent before v25, where no ground existed — an empty list is the
  // value-preserving answer, not a corrupt save.
  const foodSeeds = expectDepositSeeds(world.foodDeposits ?? [], "world.foodDeposits");
  const bounds = { width, height };
  // Terrain and deposits are regenerated from the config: their cells must
  // lie inside the world the save describes.
  for (const key of blockedCells) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(x, y, bounds)) {
      throw new SaveValidationError(`world.blockedCells is out of bounds: ${key}`);
    }
  }
  for (const seed of [...woodSeeds, ...stoneSeeds, ...foodSeeds]) {
    if (!inBounds(seed.x, seed.y, bounds)) {
      throw new SaveValidationError(`world deposit is out of bounds: ${seed.x},${seed.y}`);
    }
  }
  return {
    seed: expectString(world.seed, "world.seed"),
    width,
    height,
    blockedCells,
    woodDeposits: woodSeeds,
    stoneDeposits: stoneSeeds,
    foodDeposits: foodSeeds,
  };
}

/**
 * Les trois tables de gisements, chacune vérifiée dans les bornes du monde.
 * v25 (Step152) : une sauvegarde antérieure aux clairières les charge PLEINES
 * depuis sa propre config — les graines sont celles du monde, rien n'est
 * inventé.
 */
function readDepositTables(
  doc: Record<string, unknown>,
  foodSeeds: readonly DepositSeed[],
  bounds: { width: number; height: number },
): DepositTables {
  const deposits = doc.deposits;
  if (!isRecord(deposits)) throw new SaveValidationError("save.deposits missing");
  const woodDeposits = expectDeposits(deposits.wood, "deposits.wood");
  const stoneDeposits = expectDeposits(deposits.stone, "deposits.stone");
  const foodDeposits =
    deposits.food === undefined
      ? normalizeDeposits(foodSeeds)
      : expectDeposits(deposits.food, "deposits.food");
  for (const [field, record] of [
    ["wood", woodDeposits],
    ["stone", stoneDeposits],
    ["food", foodDeposits],
  ] as const) {
    for (const key of Object.keys(record)) {
      const { x, y } = parseCellKey(key);
      if (!inBounds(x, y, bounds)) {
        throw new SaveValidationError(`deposits.${field} has an out-of-bounds cell: ${key}`);
      }
    }
  }
  return { woodDeposits, stoneDeposits, foodDeposits };
}

/**
 * The world half of a save: terrain is REGENERATED from the configuration
 * (ADR-005), so the config and every deposit cell must be consistent with the
 * map before any colony field is read.
 */
export function readWorld(doc: Record<string, unknown>): WorldParts {
  const world = doc.world;
  if (!isRecord(world)) throw new SaveValidationError("save.world missing");
  const config = readWorldConfig(world);
  const generated = createWorld(config); // deterministic regeneration (ADR-005)
  const bounds = { width: config.width, height: config.height };
  const tables = readDepositTables(doc, config.foodDeposits ?? [], bounds);
  return { config, generated, ...tables };
}

/** Le stock et le report de pourrissement (Step067). */
export function readResources(doc: Record<string, unknown>): {
  stock: ResourceStock;
  foodSpoilCarry: number;
} {
  const resources = doc.resources;
  if (!isRecord(resources)) throw new SaveValidationError("save.resources missing");
  const stock: ResourceStock = {
    food: expectNonNegativeNumber(resources.food, "resources.food"),
    water: expectNonNegativeNumber(resources.water, "resources.water"),
    money: expectNonNegativeNumber(resources.money, "resources.money"),
    wood: expectNonNegativeNumber(resources.wood, "resources.wood"),
    stone: expectNonNegativeNumber(resources.stone, "resources.stone"),
    planks: expectNonNegativeNumber(resources.planks, "resources.planks"),
    // v23 (D7, 2026-11-21): absent in older saves, where nothing wore out.
    tools:
      resources.tools === undefined
        ? 0
        : expectNonNegativeNumber(resources.tools, "resources.tools"),
  };

  // Food conservation (Step067): the carry is a fraction of a unit. Values at
  // or above 1 would mean a whole unit was already spoiled, so they are
  // corrupt data, not plausible state — reject instead of normalizing.
  const foodSpoilCarry = expectNonNegativeNumber(doc.foodSpoilCarry, "foodSpoilCarry");
  if (foodSpoilCarry >= 1) {
    throw new SaveValidationError("save.foodSpoilCarry must be < 1");
  }

  return { stock, foodSpoilCarry };
}

/**
 * La grille bâtie, et les cellules qu'elle occupe (les routes s'en servent juste
 * après pour refuser un recouvrement).
 */
