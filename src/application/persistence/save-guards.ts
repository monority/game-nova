import { parseCellKey } from "@/domain/shared/cells.js";
import type { Deposits } from "@/domain/world/deposits.js";
import { SaveValidationError } from "./save-format.js";

/**
 * Strict shape guards (Step097 split): every field a save claims to have is
 * either read or rejected — a default is a decision the migration chain makes,
 * never something a guard invents. Split out of `save.ts` because the parse and
 * the migrations both need the same vocabulary; no rule changed.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function expectString(value: unknown, field: string): string {
  if (typeof value !== "string") throw new SaveValidationError(`${field} must be a string`);
  return value;
}

export function expectBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new SaveValidationError(`${field} must be a boolean`);
  return value;
}

export function expectInt(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new SaveValidationError(`${field} must be an integer`);
  }
  return value;
}

export function expectPositiveInt(value: unknown, field: string): number {
  const n = expectInt(value, field);
  if (n < 1) throw new SaveValidationError(`${field} must be >= 1`);
  return n;
}

export function expectNonNegativeInt(value: unknown, field: string): number {
  const n = expectInt(value, field);
  if (n < 0) throw new SaveValidationError(`${field} must be >= 0`);
  return n;
}

export function expectNonNegativeNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new SaveValidationError(`${field} must be a finite number >= 0`);
  }
  return value;
}

export function expectDepositSeeds(
  value: unknown,
  field: string,
): Array<{ x: number; y: number; amount: number }> {
  if (!Array.isArray(value)) throw new SaveValidationError(`${field} must be an array`);
  return value.map((entry, i) => {
    if (!isRecord(entry)) throw new SaveValidationError(`${field}[${i}] must be an object`);
    return {
      x: expectInt(entry.x, `${field}[${i}].x`),
      y: expectInt(entry.y, `${field}[${i}].y`),
      amount: expectNonNegativeNumber(entry.amount, `${field}[${i}].amount`),
    };
  });
}

export function expectCellKeyArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) throw new SaveValidationError(`${field} must be an array`);
  for (const entry of value) {
    if (typeof entry !== "string") throw new SaveValidationError(`${field} entries must be strings`);
    try {
      parseCellKey(entry);
    } catch {
      throw new SaveValidationError(`${field} contains an invalid cell key: ${entry}`);
    }
  }
  return value;
}

export function expectDeposits(value: unknown, field: string): Deposits {
  if (!isRecord(value)) throw new SaveValidationError(`${field} must be an object`);
  const deposits: Deposits = {};
  for (const [key, raw] of Object.entries(value)) {
    try {
      parseCellKey(key);
    } catch {
      throw new SaveValidationError(`${field} has an invalid cell key: ${key}`);
    }
    if (!isRecord(raw)) throw new SaveValidationError(`${field}.${key} must be an object`);
    const remaining = expectNonNegativeNumber(raw.remaining, `${field}.${key}.remaining`);
    const capacity = expectNonNegativeNumber(raw.capacity, `${field}.${key}.capacity`);
    // Tier1: a deposit can never hold more than its regrowth ceiling —
    // remaining > capacity is corrupt, not a plausible state.
    if (remaining > capacity) {
      throw new SaveValidationError(`${field}.${key}.remaining exceeds capacity`);
    }
    deposits[key] = { remaining, capacity };
  }
  return deposits;
}
