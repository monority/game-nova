import { depositCapacities } from "@/domain/world/deposits.js";
import { WATER_PRESSURE_GRAVE_THRESHOLD } from "@/domain/water/water.js";
import { isRecord } from "./save-guards.js";
import { SaveValidationError } from "./save-format.js";

/**
 * The migration chain (Step097 split): one function per version step, applied
 * in order until the document speaks the current format. Every step is
 * VALUE-PRESERVING — a default is chosen only where the old save could not
 * express the field, and the doc comment says why that default is the one the
 * colony would have had. A step that has to invent a number is a design change,
 * not a migration.
 *
 * Split out of `save.ts` so that adding a field is a one-line table entry plus
 * one function, instead of an edit inside a 689-line file. No rule changed.
 */

/**
 * Applies the steps in order: v13 → … → v22, then the optional fields of v23-v26
 * (wear flag, residence level, foraging grounds, age-start population,
 * difficulty), whose absence has a value-preserving default in the loader and
 * needs no step.
 */
export function migrateToCurrent(document: Record<string, unknown>): Record<string, unknown> {
  let doc = document;
  if (Number(doc.formatVersion) === 13) doc = migrateV13ToV14(doc);
  if (Number(doc.formatVersion) === 14) doc = migrateV14ToV15(doc);
  if (Number(doc.formatVersion) === 15) doc = migrateV15ToV16(doc);
  if (Number(doc.formatVersion) === 16) doc = migrateV16ToV17(doc);
  if (Number(doc.formatVersion) === 17) doc = migrateV17ToV18(doc);
  if (Number(doc.formatVersion) === 18) doc = migrateV18ToV19(doc);
  if (Number(doc.formatVersion) === 19) doc = migrateV19ToV20(doc);
  if (Number(doc.formatVersion) === 20) doc = migrateV20ToV21(doc);
  if (Number(doc.formatVersion) === 21) doc = migrateV21ToV22(doc);
  return doc;
}

/**
 * v21 -> v22 (Step082b, Step082a model B1): add the hydric reserve latch.
 * Not a free default: before the latch, the reserve engaged whenever the gauge
 * sat in the grave band, so a colony saved in crisis must reload armed and one
 * saved outside it unarmed — exactly what `waterPressure >= 75` expresses.
 * Value-preserving: a migrated colony staffs what it staffed before the load.
 */
function migrateV21ToV22(document: Record<string, unknown>): Record<string, unknown> {
  const pressure = document.waterPressure;
  return {
    ...document,
    formatVersion: 22,
    waterReserveLatched:
      typeof pressure === "number" && pressure >= WATER_PRESSURE_GRAVE_THRESHOLD,
  };
}

/**
 * v20 -> v21 (Step081, Step080 model B): add the consecutive-critical-tick
 * counter, defaulting to 0. Value-preserving: a Step079 save never counted
 * ticks of crisis, and inventing progress would turn a reload into a departure.
 * Effect: a colony saved mid-crisis restarts its ten ticks — a delay, never a
 * departure the player did not live through.
 */
function migrateV20ToV21(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 21,
    waterCrisisTicks: 0,
  };
}

/**
 * v19 -> v20 (Step078): add the hydric pressure gauge, defaulting to 0.
 * Value-preserving: a colony carried no pressure before the gauge existed, and
 * inventing a non-zero one would turn a reload into a crisis.
 */
function migrateV19ToV20(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 20,
    waterPressure: 0,
  };
}

/**
 * v18 -> v19 (Step067): add the food conservation carry, defaulting to 0.
 * Value-preserving: no stock changes and no food is destroyed on load — a
 * migrated colony behaves exactly as it would have with no carry so far
 * (the fractional remainder at the moment of migration is unknowable, and
 * inventing one would rewrite the player's granary).
 */
function migrateV18ToV19(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 19,
    foodSpoilCarry: 0,
  };
}

/**
 * v17 -> v18 (Step047): add controlled events, defaulting to off/none.
 * No active event can exist in a v17 save (the system did not exist) —
 * value-preserving defaults only.
 */
function migrateV17ToV18(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 18,
    events: [],
    eventsEnabled: false,
    eventFrequency: "normal",
    eventsDrawn: 0,
    nextEventTick: 0,
  };
}

/**
 * v13 → v14 (Step009): add the mothball flag, defaulting every existing
 * building to active — value-preserving, no existing field renamed.
 */
function migrateV13ToV14(document: Record<string, unknown>): Record<string, unknown> {
  const buildings = document.buildings;
  if (!Array.isArray(buildings)) {
    throw new SaveValidationError("save.buildings must be an array");
  }
  return {
    ...document,
    formatVersion: 14,
    buildings: buildings.map((raw) =>
      isRecord(raw) ? { active: true, ...raw } : raw,
    ),
  };
}

/** v14 → v15 (Step014): add the pollution stock, defaulting to 0. */
function migrateV14ToV15(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 15,
    pollution: 0,
  };
}

/** v15 -> v16 (Step016): add age + researched techs, defaulting to Age 1 / none. */
function migrateV15ToV16(document: Record<string, unknown>): Record<string, unknown> {
  return {
    ...document,
    formatVersion: 16,
    age: 1,
    researchedTechs: [],
  };
}

/** v16 -> v17 (Step018): deposit cells gain a regrowth capacity ceiling. */
function migrateV16ToV17(document: Record<string, unknown>): Record<string, unknown> {
  const world = (document.world ?? {}) as {
    woodDeposits?: Array<{ x: number; y: number; amount: number }>;
    stoneDeposits?: Array<{ x: number; y: number; amount: number }>;
  };
  const withCapacities = (
    deposits: unknown,
    seeds: Array<{ x: number; y: number; amount: number }> | undefined,
    label: string,
  ): Record<string, unknown> => {
    // A missing/corrupt deposits record is invalid input, not an empty
    // colony: healing it as {} would load with zero deposits silently.
    if (!isRecord(deposits)) throw new SaveValidationError(`${label} missing or corrupt (v16)`);
    const capacities = depositCapacities(seeds ?? []);
    const out: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(deposits)) {
      const entry = (raw ?? {}) as { remaining?: unknown };
      out[key] = { remaining: entry.remaining, capacity: capacities[key] ?? entry.remaining ?? 0 };
    }
    return out;
  };
  const deposits = (document.deposits ?? {}) as Record<string, unknown>;
  return {
    ...document,
    // Tier1: literal version, matching the idiom of the sibling migrations —
    // referencing SAVE_VERSION here would silently mislabel if it ever moved.
    formatVersion: 17,
    deposits: {
      wood: withCapacities(deposits.wood, world.woodDeposits, "save.deposits.wood"),
      stone: withCapacities(deposits.stone, world.stoneDeposits, "save.deposits.stone"),
    },
  };
}
